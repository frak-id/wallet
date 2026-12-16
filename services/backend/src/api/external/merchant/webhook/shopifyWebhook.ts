import { log } from "@backend-infrastructure";
import { HttpError, t } from "@backend-utils";
import { isRunningInProd } from "@frak-labs/app-essentials";
import { Elysia } from "elysia";
import {
    formatLineAmount,
    type PurchaseStatus,
    sumLineAmounts,
    toPurchaseItem,
} from "../../../../domain/purchases";
import { PurchasesContext } from "../../../../domain/purchases/context";
import {
    type OrderFinancialStatus,
    type ShopifyOrderUpdateWebhookDto,
    shopifyNoteAttributes,
} from "../../../../domain/purchases/dto/ShopifyWebhook";
import { OrchestrationContext } from "../../../../orchestration/context";
import { resolveAndVerifyWebhook } from "./resolveAndVerifyWebhook";
import { hasRenewalSignal, pendingSubscription } from "./subscriptionSignals";

// Oldest payload verified against; later versions keep every order field read here.
const MIN_SHOPIFY_API_VERSION = "2024-10";

export function isSupportedShopifyApiVersion(version?: string): boolean {
    return (
        version !== undefined &&
        /^\d{4}-\d{2}$/.test(version) &&
        version >= MIN_SHOPIFY_API_VERSION
    );
}

export const shopifyWebhook = new Elysia()
    .guard({
        headers: t.Partial(
            t.Object({
                "x-shopify-hmac-sha256": t.String(),
                "x-shopify-api-version": t.String(),
                "x-shopify-order-id": t.Optional(t.String()),
                "x-shopify-test": t.Optional(t.Boolean()),
                "x-shopify-shop-domain": t.String(),
                "x-shopify-topic": t.String(),
            })
        ),
        params: t.Object({
            merchantId: t.Optional(t.String()),
        }),
    })
    .onBeforeHandle(({ headers }) => {
        if (headers["x-shopify-test"] && isRunningInProd) {
            throw HttpError.badRequest(
                "WEBHOOK_ERROR",
                "Shopify test aren't accepted in production"
            );
        }
        if (!isSupportedShopifyApiVersion(headers["x-shopify-api-version"])) {
            log.warn(
                {
                    shopifyApiVersion: headers["x-shopify-api-version"],
                },
                "Unsupported shopify version, could behave strangely"
            );
        }
        if (!headers["x-shopify-order-id"]) {
            throw HttpError.badRequest("WEBHOOK_ERROR", "Missing order id");
        }
        if (!headers["x-shopify-topic"]?.startsWith("orders/")) {
            throw HttpError.badRequest(
                "WEBHOOK_ERROR",
                "Unsupported shopify topic"
            );
        }
    })
    .post(
        "/shopify",
        async ({ params: { merchantId }, body, headers }) => {
            const webhookData = JSON.parse(
                body
            ) as ShopifyOrderUpdateWebhookDto;
            if (
                webhookData?.id !==
                Number.parseInt(headers["x-shopify-order-id"] ?? "0", 10)
            ) {
                throw HttpError.badRequest(
                    "WEBHOOK_ERROR",
                    "Order id mismatch"
                );
            }
            if (headers["x-shopify-test"] !== webhookData?.test) {
                throw HttpError.badRequest(
                    "WEBHOOK_ERROR",
                    "Test field mismatch"
                );
            }

            const resolved = await resolveAndVerifyWebhook({
                merchantId,
                body,
                signature: headers["x-shopify-hmac-sha256"],
            });

            const purchaseStatus = mapFinancialStatus(
                webhookData.financial_status
            );

            // Extract frak-client-id from cart note_attributes for ad-blocker-resistant identity linking
            const clientIdNote = shopifyNoteAttributes(webhookData).find(
                (attr) => attr.name === "_frak-client-id"
            )?.value;
            const frakClientId =
                typeof clientIdNote === "string" ? clientIdNote : undefined;

            const customerId: unknown = webhookData.customer?.id;
            const externalCustomerId =
                typeof customerId === "number" || typeof customerId === "string"
                    ? String(customerId)
                    : undefined;
            // The order still goes through for linking and refunds, with an empty customer id.
            if (!externalCustomerId) {
                log.warn(
                    {
                        merchantId: resolved.merchantId,
                        purchaseExternalId: webhookData.id,
                        topic: headers["x-shopify-topic"],
                        sourceName: webhookData.source_name,
                        hasFrakClientId: frakClientId !== undefined,
                    },
                    "Shopify order without a customer"
                );
            }

            log.debug(
                {
                    merchantId: resolved.merchantId,
                    purchaseStatus,
                    purchaseExternalId: webhookData.id,
                    status: webhookData.financial_status,
                    notes: webhookData.note_attributes,
                },
                "Handling new shopify webhook event"
            );

            const renewalSignal = hasRenewalSignal(webhookData);
            const pending = await pendingSubscription({
                provider:
                    PurchasesContext.services.subscriptionConnection.trackedProvider(
                        resolved.webhook,
                        new Date()
                    ),
                order: webhookData,
                renewalSignal,
                // An empty customer id would match every other order without a customer.
                hasKnownSubscriber: async () =>
                    externalCustomerId
                        ? PurchasesContext.repositories.purchase.hasSubscriptionOrder(
                              {
                                  webhookId: resolved.webhook.id,
                                  externalCustomerId,
                              }
                          )
                        : false,
            });

            await OrchestrationContext.orchestrators.purchaseWebhook.upsertPurchase(
                {
                    purchase: {
                        webhookId: resolved.webhook.id,
                        externalId: webhookData.id.toString(),
                        externalCustomerId: externalCustomerId ?? "",
                        purchaseToken:
                            webhookData.checkout_token ?? webhookData.token,
                        status: purchaseStatus,
                        totalPrice: webhookData.total_price,
                        currencyCode: webhookData.currency,
                        orderedAt: parseOrderTime(webhookData.created_at),
                        subscription: pending?.subscription,
                    },
                    purchaseItems: webhookData.line_items.map((item) =>
                        toPurchaseItem({
                            productId: item.product_id,
                            price: item.price,
                            totalPrice: lineTotalPaid(
                                item,
                                webhookData.taxes_included === true
                            ),
                            name: item.name,
                            title: item.title,
                            quantity: item.quantity,
                            sku: item.sku,
                        })
                    ),
                    merchantId: resolved.merchantId,
                    clientId: frakClientId,
                    skipAttribution: renewalSignal,
                    subscriptionSignal: pending?.signal,
                }
            );

            return "ok";
        },
        {
            parse: "text",
            body: t.String(),
            params: t.Object({
                merchantId: t.Optional(t.String()),
            }),
        }
    );

/**
 * Amount actually paid for a Shopify line: `price` is the pre-discount unit
 * price, `discount_allocations` the order's discounts apportioned to this line,
 * and `tax_lines` is only additive when the shop prices tax-exclusively.
 */
function lineTotalPaid(
    item: ShopifyOrderUpdateWebhookDto["line_items"][number],
    taxesIncluded: boolean
): string | undefined {
    const price = Number(item.price);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(price) || !Number.isFinite(quantity)) {
        return undefined;
    }
    const discounted =
        price * quantity - sumLineAmounts(item.discount_allocations);
    const tax = taxesIncluded ? 0 : sumLineAmounts(item.tax_lines);
    return formatLineAmount(discounted + tax);
}

/** An unparseable time is dropped: storing it would fail every redelivery of the order. */
function parseOrderTime(createdAt: string | undefined): Date | undefined {
    const time = new Date(createdAt ?? "");
    return Number.isNaN(time.getTime()) ? undefined : time;
}

function mapFinancialStatus(
    financialStatus: OrderFinancialStatus
): PurchaseStatus {
    if (financialStatus === "paid") {
        return "confirmed";
    }
    // Treat partial and full refunds the same: any refund voids attribution
    // and triggers reward cancellation for rewards still in their lockup window.
    if (
        financialStatus === "refunded" ||
        financialStatus === "partially_refunded"
    ) {
        return "refunded";
    }
    if (financialStatus === "voided") {
        return "cancelled";
    }

    return "pending";
}
