import { db, log, type PgRunner } from "@backend-infrastructure";
import {
    aliasedTable,
    and,
    count,
    desc,
    eq,
    exists,
    getTableColumns,
    gt,
    inArray,
    isNotNull,
    isNull,
    lt,
    lte,
    min,
    ne,
    not,
    notExists,
    notInArray,
    or,
    type SQL,
    sql,
} from "drizzle-orm";
import {
    type MerchantWebhook,
    merchantWebhooksTable,
    type PurchaseInsert,
    type PurchaseItemInsert,
    type PurchaseItemSelect,
    type PurchaseSelect,
    purchaseItemsTable,
    purchasesTable,
} from "../db/schema";
import { formatLineAmount, resolveLineTotal } from "../dto/lineItem";
import type { SubscriptionProvider } from "../schemas";
import type { PurchaseSubscription } from "../subscription/types";

// Self-join alias: the NOT EXISTS probes the same table the UPDATE writes.
const taken = aliasedTable(purchaseItemsTable, "taken");
const linkedOrder = aliasedTable(purchasesTable, "linked_order");

const isPendingSubscription = sql`${purchasesTable.subscription}->>'state' = 'pending'`;

/** A pending order held for an operator is never selected, deferred or dropped; clearing its `reason` queues it again. */
const isNotHeld = sql`coalesce(${purchasesTable.subscription}->>'reason', '') <> 'currency_mismatch'`;

/** Latest orders read per customer: enough to find the subscriber, bounded for a customer with years of renewals. */
const MAX_LINKED_ORDERS = 100;

/** A Frak-linked subscription order of the same customer: the only way a renewal reaches a plan. */
function hasLinkedSubscriptionOrder(): SQL {
    return exists(
        db
            .select({ one: sql`1` })
            .from(linkedOrder)
            .where(
                and(
                    eq(linkedOrder.webhookId, purchasesTable.webhookId),
                    eq(
                        linkedOrder.externalCustomerId,
                        purchasesTable.externalCustomerId
                    ),
                    isNotNull(linkedOrder.identityGroupId),
                    sql`${linkedOrder.subscription}->>'state' = 'resolved'`,
                    sql`${linkedOrder.subscription}->>'kind' IN ('checkout', 'renewal', 'prepaid_shipment')`
                )
            )
    );
}

/** Linked to an identity (it has an interaction) or placed by a linked subscriber. */
function isWorthResolving(): SQL {
    return sql`(${isNotNull(purchasesTable.identityGroupId)} or ${hasLinkedSubscriptionOrder()})`;
}

/** Which webhooks a bulk update touches. */
type WebhookScope = { only: number[] } | { except: number[] };

function inScope(scope: WebhookScope | undefined): SQL | undefined {
    if (!scope) return undefined;
    if ("only" in scope) {
        return inArray(purchasesTable.webhookId, scope.only);
    }
    return scope.except.length > 0
        ? notInArray(purchasesTable.webhookId, scope.except)
        : undefined;
}

type PurchaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Fills a missing subscription, and lets a late strong signal raise a pending
 * order to a possible renewal without resetting its backoff. A settled order is
 * never rewritten, nor moved back to pending.
 */
function redeliveredSubscription(incoming: PurchaseSubscription): SQL {
    const stored = purchasesTable.subscription;
    const fill = sql`coalesce(${stored}, ${JSON.stringify(incoming)}::jsonb)`;
    if (incoming.candidate !== "possible_renewal") return fill;
    return sql`case when ${stored}->>'state' = 'pending' then jsonb_set(${stored}, '{candidate}', '"possible_renewal"') else ${fill} end`;
}

/**
 * Collapse items that share the line key `(purchase_id, external_id, sku)`.
 *
 * Two such rows in one statement make Postgres reject the whole insert with
 * "ON CONFLICT DO UPDATE command cannot affect row a second time", so the merge
 * is what keeps a variant cart insertable at all. Quantities and line totals are
 * summed rather than dropped — dropping is the truncation this guards against.
 */
function mergeDuplicateItems(
    items: PurchaseItemInsert[],
    purchaseId: string
): PurchaseItemInsert[] {
    const byKey = new Map<string, PurchaseItemInsert>();

    for (const item of items) {
        const key = `${item.externalId}\u0000${item.sku ?? ""}`;
        const existing = byKey.get(key);
        if (!existing) {
            byKey.set(key, item);
            continue;
        }

        log.debug(
            {
                purchaseId,
                externalId: item.externalId,
                sku: item.sku ?? null,
            },
            "Merged purchase line items sharing a product id and sku"
        );

        byKey.set(key, {
            ...existing,
            quantity: existing.quantity + item.quantity,
            totalPrice: sumLineTotals(existing, item),
        });
    }

    return [...byKey.values()];
}

/**
 * Sum two merged lines' paid totals, falling back to `price * quantity` for a
 * side that carries none so a partial total never understates the merged line.
 */
function sumLineTotals(
    a: PurchaseItemInsert,
    b: PurchaseItemInsert
): string | null {
    if (a.totalPrice == null && b.totalPrice == null) return null;
    return formatLineAmount(resolveLineTotal(a) + resolveLineTotal(b)) ?? null;
}

export class PurchaseRepository {
    async findByOrderAndToken(
        orderId: string,
        token: string
    ): Promise<PurchaseSelect | null> {
        const result = await db.query.purchasesTable.findFirst({
            where: and(
                eq(purchasesTable.externalId, orderId),
                eq(purchasesTable.purchaseToken, token)
            ),
        });
        return result ?? null;
    }

    async upsertWithItems(params: {
        purchase: PurchaseInsert;
        items: PurchaseItemInsert[];
        identityGroupId?: string;
    }): Promise<{
        purchaseId: string;
        items: PurchaseItemInsert[];
        subscription: PurchaseSubscription | null;
        createdAt: Date | null;
        orderedAt: Date | null;
    }> {
        const { purchase, items, identityGroupId } = params;

        return db.transaction(async (trx) => {
            const inserted = await trx
                .insert(purchasesTable)
                .values({
                    ...purchase,
                    identityGroupId,
                })
                .onConflictDoUpdate({
                    target: [
                        purchasesTable.externalId,
                        purchasesTable.webhookId,
                    ],
                    set: {
                        status: purchase.status,
                        totalPrice: purchase.totalPrice,
                        currencyCode: purchase.currencyCode,
                        updatedAt: new Date(),
                        ...(purchase.purchaseToken
                            ? { purchaseToken: purchase.purchaseToken }
                            : {}),
                        ...(purchase.subscription
                            ? {
                                  subscription: redeliveredSubscription(
                                      purchase.subscription
                                  ),
                              }
                            : {}),
                        // Fill-only: the order time never moves once stored.
                        ...(purchase.orderedAt
                            ? {
                                  orderedAt: sql`coalesce(${purchasesTable.orderedAt}, ${purchase.orderedAt.toISOString()}::timestamptz)`,
                              }
                            : {}),
                        // First-writer-wins: Shopify/Magento redeliver `orders/updated`
                        // repeatedly (capture, fulfilment, refund), and this
                        // identityGroupId derives from a client-controlled
                        // `_frak-client-id` cart attribute. Overwriting on every
                        // redelivery would let an attacker who completes a real order
                        // with a victim's clientId planted in the cart repoint
                        // attribution after the fact. COALESCE keeps whatever the row
                        // already has (a bare column reference here is the EXISTING
                        // row, not `excluded`) and only fills it in when still NULL —
                        // done in SQL so it can't race across concurrent deliveries.
                        ...(identityGroupId
                            ? {
                                  identityGroupId: sql`coalesce(${purchasesTable.identityGroupId}, ${identityGroupId})`,
                              }
                            : {}),
                    },
                })
                .returning({
                    purchaseId: purchasesTable.id,
                    subscription: purchasesTable.subscription,
                    createdAt: purchasesTable.createdAt,
                    orderedAt: purchasesTable.orderedAt,
                });

            const purchaseId = inserted[0]?.purchaseId;
            if (!purchaseId) {
                throw new Error("Failed to insert purchase");
            }

            const mergedItems = mergeDuplicateItems(items, purchaseId);
            await this.insertItems(trx, purchaseId, mergedItems);

            return {
                purchaseId,
                items: mergedItems,
                subscription: inserted[0]?.subscription ?? null,
                createdAt: inserted[0]?.createdAt ?? null,
                orderedAt: inserted[0]?.orderedAt ?? null,
            };
        });
    }

    private async insertItems(
        trx: PurchaseTransaction,
        purchaseId: string,
        items: PurchaseItemInsert[]
    ): Promise<void> {
        // `items` is optional on the custom and Magento webhooks. A delivery
        // carrying none must leave the stored lines untouched, never reconcile
        // against an empty set and wipe the order.
        if (items.length === 0) return;

        await this.backfillMissingSkus(trx, purchaseId, items);
        await this.deleteItemsAbsentFrom(trx, purchaseId, items);

        await trx
            .insert(purchaseItemsTable)
            .values(items.map((item) => ({ ...item, purchaseId })))
            .onConflictDoUpdate({
                target: [
                    purchaseItemsTable.purchaseId,
                    purchaseItemsTable.externalId,
                    purchaseItemsTable.sku,
                ],
                set: {
                    // Fill-only: `excluded` is the incoming row, the qualified
                    // column the stored one.
                    totalPrice: sql`coalesce(excluded.${sql.raw(purchaseItemsTable.totalPrice.name)}, ${purchaseItemsTable.totalPrice})`,
                    imageUrl: sql`coalesce(excluded.${sql.raw(purchaseItemsTable.imageUrl.name)}, ${purchaseItemsTable.imageUrl})`,
                },
            });
    }

    /**
     * Adopt sku-less rows written before the merchant's plugin sent SKUs,
     * preserving the enrichments already stored on them.
     *
     * The sku is part of the line key, so without this a redelivery that starts
     * carrying one leaves the stored NULL row behind for the reconciliation to
     * delete, losing its `total_price` and `image_url`.
     */
    private async backfillMissingSkus(
        trx: PurchaseTransaction,
        purchaseId: string,
        items: PurchaseItemInsert[]
    ): Promise<void> {
        const skusByExternalId = new Map<string, (string | null)[]>();
        for (const item of items) {
            const skus = skusByExternalId.get(item.externalId) ?? [];
            skus.push(item.sku ?? null);
            skusByExternalId.set(item.externalId, skus);
        }

        // Only where the product has exactly one incoming line, and it carries
        // a sku: with more the stored NULL cannot be attributed to a variant.
        const adoptable: [string, string][] = [];
        for (const [externalId, skus] of skusByExternalId) {
            const [sku] = skus;
            if (skus.length === 1 && sku != null) {
                adoptable.push([externalId, sku]);
            }
        }

        for (const [externalId, sku] of adoptable) {
            await trx
                .update(purchaseItemsTable)
                .set({ sku })
                .where(
                    and(
                        eq(purchaseItemsTable.purchaseId, purchaseId),
                        eq(purchaseItemsTable.externalId, externalId),
                        isNull(purchaseItemsTable.sku),
                        // The target key may already exist, and adopting onto it
                        // would violate `purchase_items_line_idx`.
                        notExists(
                            trx
                                .select({ one: sql`1` })
                                .from(taken)
                                .where(
                                    and(
                                        eq(taken.purchaseId, purchaseId),
                                        eq(taken.externalId, externalId),
                                        eq(taken.sku, sku)
                                    )
                                )
                        )
                    )
                );
        }
    }

    /**
     * Drop stored lines absent from the delivery, so the stored set equals
     * the incoming one and both claim paths read the same items.
     */
    private async deleteItemsAbsentFrom(
        trx: PurchaseTransaction,
        purchaseId: string,
        items: PurchaseItemInsert[]
    ): Promise<void> {
        const stale = items.map(
            (item) =>
                sql`not (${purchaseItemsTable.externalId} = ${item.externalId} and ${purchaseItemsTable.sku} is not distinct from ${item.sku ?? null})`
        );

        await trx
            .delete(purchaseItemsTable)
            .where(
                and(eq(purchaseItemsTable.purchaseId, purchaseId), ...stale)
            );
    }

    /**
     * Repoint a purchase's attribution, compare-and-swap on the value the
     * caller observed.
     *
     * Same first-writer-wins concern as `upsertWithItems`: `/track/purchase`
     * is unauthenticated and reaches this through a late claim, so a plain
     * `WHERE id = ?` would let two concurrent claims both read a NULL
     * `identity_group_id` and both write, last one silently winning.
     * Swapping on the observed value makes the DB arbitrate instead.
     *
     * @returns The row's attribution after the attempt: `identityGroupId` when
     *   the swap landed, or whatever the winning writer stored when it didn't.
     */
    async updateIdentityGroup(
        purchaseId: string,
        identityGroupId: string,
        expectedIdentityGroupId: string | null
    ): Promise<string | null> {
        const updated = await db
            .update(purchasesTable)
            .set({ identityGroupId, updatedAt: new Date() })
            .where(
                and(
                    eq(purchasesTable.id, purchaseId),
                    expectedIdentityGroupId === null
                        ? isNull(purchasesTable.identityGroupId)
                        : eq(
                              purchasesTable.identityGroupId,
                              expectedIdentityGroupId
                          )
                )
            )
            .returning({ identityGroupId: purchasesTable.identityGroupId });

        if (updated.length > 0) {
            return identityGroupId;
        }

        const current = await db.query.purchasesTable.findFirst({
            where: eq(purchasesTable.id, purchaseId),
            columns: { identityGroupId: true },
        });
        return current?.identityGroupId ?? null;
    }

    async getWebhookByMerchantId(
        merchantId: string
    ): Promise<MerchantWebhook | null> {
        const result = await db.query.merchantWebhooksTable.findFirst({
            where: eq(merchantWebhooksTable.merchantId, merchantId),
        });
        return result ?? null;
    }

    async findByMerchantAndCheckoutToken(params: {
        webhookId: number;
        checkoutToken: string;
    }): Promise<PurchaseSelect | null> {
        const { webhookId, checkoutToken } = params;
        const result = await db.query.purchasesTable.findFirst({
            where: and(
                eq(purchasesTable.purchaseToken, checkoutToken),
                eq(purchasesTable.webhookId, webhookId)
            ),
        });
        return result ?? null;
    }

    async findByIds(ids: string[]): Promise<PurchaseSelect[]> {
        if (ids.length === 0) return [];
        return db
            .select()
            .from(purchasesTable)
            .where(inArray(purchasesTable.id, ids));
    }

    /**
     * What an order's interaction derives its subscription block and date from.
     * Keyed like the interaction: its payload's `purchaseId` is not always a purchase row.
     */
    async findSubscriptionState(
        order: { merchantId: string; externalId: string },
        runner: PgRunner = db
    ): Promise<Pick<
        PurchaseSelect,
        "subscription" | "orderedAt" | "createdAt"
    > | null> {
        const [row] = await runner
            .select({
                subscription: purchasesTable.subscription,
                orderedAt: purchasesTable.orderedAt,
                createdAt: purchasesTable.createdAt,
            })
            .from(purchasesTable)
            .innerJoin(
                merchantWebhooksTable,
                eq(merchantWebhooksTable.id, purchasesTable.webhookId)
            )
            .where(
                and(
                    eq(merchantWebhooksTable.merchantId, order.merchantId),
                    eq(purchasesTable.externalId, order.externalId)
                )
            )
            .limit(1);
        return row ?? null;
    }

    async findItemsByPurchaseId(
        purchaseId: string
    ): Promise<PurchaseItemSelect[]> {
        return db
            .select()
            .from(purchaseItemsTable)
            .where(eq(purchaseItemsTable.purchaseId, purchaseId));
    }

    /**
     * Pending subscription orders due for a resolution attempt, oldest first, at
     * most `perWebhook` of each webhook so one merchant's backlog cannot hide the rest.
     * A webhook with more than `backlog.above` due orders is drained `backlog.perWebhook` at a time.
     * Orders nobody can be rewarded for are left out: see `dropUnclaimedSubscriptions`.
     */
    async findDueSubscriptionResolutions(
        now: Date,
        limit: number,
        perWebhook: number,
        backlog: { above: number; perWebhook: number }
    ): Promise<PurchaseSelect[]> {
        const due = db
            .select({
                id: purchasesTable.id,
                position:
                    sql<number>`row_number() over (partition by ${purchasesTable.webhookId} order by ${purchasesTable.createdAt})`.as(
                        "position"
                    ),
                dueCount:
                    sql<number>`count(*) over (partition by ${purchasesTable.webhookId})`.as(
                        "due_count"
                    ),
            })
            .from(purchasesTable)
            .where(
                and(
                    isPendingSubscription,
                    isNotHeld,
                    sql`coalesce(${purchasesTable.subscription}->>'nextAttemptAt', '') <= ${now.toISOString()}`,
                    isWorthResolving()
                )
            )
            .as("due");
        return db
            .select(getTableColumns(purchasesTable))
            .from(purchasesTable)
            .innerJoin(due, eq(due.id, purchasesTable.id))
            .where(
                lte(
                    due.position,
                    sql`case when ${due.dueCount} > ${backlog.above}::int then ${Math.min(perWebhook, backlog.perWebhook)}::int else ${perWebhook}::int end`
                )
            )
            .orderBy(purchasesTable.createdAt)
            .limit(limit);
    }

    /** Webhooks with a pending order older than `cutoff` that never got linked. */
    async findWebhookIdsWithUnclaimedSubscriptions(
        cutoff: Date
    ): Promise<number[]> {
        const rows = await db
            .selectDistinct({ webhookId: purchasesTable.webhookId })
            .from(purchasesTable)
            .where(
                and(
                    isPendingSubscription,
                    isNotHeld,
                    lt(purchasesTable.createdAt, cutoff),
                    not(isWorthResolving())
                )
            );
        return rows.map((row) => row.webhookId);
    }

    /** Pending orders older than `cutoff` that never got linked: the provider is never asked. */
    async dropUnclaimedSubscriptions(
        cutoff: Date,
        scope?: WebhookScope
    ): Promise<
        Pick<
            PurchaseSelect,
            "id" | "webhookId" | "externalId" | "createdAt" | "subscription"
        >[]
    > {
        if (scope && "only" in scope && scope.only.length === 0) return [];
        return db
            .update(purchasesTable)
            .set({
                subscription: sql`${purchasesTable.subscription} || '{"state":"unresolved","nextAttemptAt":null,"reason":"unclaimed"}'::jsonb`,
                updatedAt: new Date(),
            })
            .where(
                and(
                    isPendingSubscription,
                    isNotHeld,
                    lt(purchasesTable.createdAt, cutoff),
                    not(isWorthResolving()),
                    inScope(scope)
                )
            )
            .returning({
                id: purchasesTable.id,
                webhookId: purchasesTable.webhookId,
                externalId: purchasesTable.externalId,
                createdAt: purchasesTable.createdAt,
                subscription: purchasesTable.subscription,
            });
    }

    /** Makes the webhook's backed-off pending orders due again, for when its provider works again. */
    async resetPendingBackoff(webhookId: number): Promise<void> {
        await db
            .update(purchasesTable)
            .set({
                subscription: sql`${purchasesTable.subscription} || '{"nextAttemptAt":null}'::jsonb`,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(purchasesTable.webhookId, webhookId),
                    isPendingSubscription,
                    sql`${purchasesTable.subscription}->>'nextAttemptAt' is not null`
                )
            );
    }

    /**
     * Pushes the webhook's due pending orders to `until` in one write, so a blocked
     * webhook stops being selected. Orders created before `createdAfter` stay due: the resolver gives them up.
     */
    async deferDueSubscriptions(
        webhookId: number,
        params: { now: Date; until: Date; createdAfter: Date }
    ): Promise<void> {
        await db
            .update(purchasesTable)
            .set({
                subscription: sql`${purchasesTable.subscription} || jsonb_build_object('nextAttemptAt', ${params.until.toISOString()}::text)`,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(purchasesTable.webhookId, webhookId),
                    isPendingSubscription,
                    isNotHeld,
                    sql`coalesce(${purchasesTable.subscription}->>'nextAttemptAt', '') <= ${params.now.toISOString()}`,
                    or(
                        isNull(purchasesTable.createdAt),
                        gt(purchasesTable.createdAt, params.createdAfter)
                    )
                )
            );
    }

    /** The webhook's pending orders a resolution can still turn into rewards. */
    async summarisePendingSubscriptions(
        webhookId: number
    ): Promise<{ count: number; oldestAt: Date | null }> {
        const [row] = await db
            .select({
                count: count(),
                oldestAt: min(purchasesTable.createdAt),
            })
            .from(purchasesTable)
            .where(
                and(
                    eq(purchasesTable.webhookId, webhookId),
                    isPendingSubscription,
                    isWorthResolving()
                )
            );
        return { count: row?.count ?? 0, oldestAt: row?.oldestAt ?? null };
    }

    async updateSubscription(
        purchaseId: string,
        subscription: PurchaseSubscription
    ): Promise<void> {
        await db
            .update(purchasesTable)
            .set({ subscription, updatedAt: new Date() })
            .where(eq(purchasesTable.id, purchaseId));
    }

    /** Whether the customer already has a resolved subscription order at this webhook. */
    async hasSubscriptionOrder(params: {
        webhookId: number;
        externalCustomerId: string;
    }): Promise<boolean> {
        const [row] = await db
            .select({ id: purchasesTable.id })
            .from(purchasesTable)
            .where(
                and(
                    eq(purchasesTable.webhookId, params.webhookId),
                    eq(
                        purchasesTable.externalCustomerId,
                        params.externalCustomerId
                    ),
                    sql`${purchasesTable.subscription}->>'state' = 'resolved'`,
                    sql`${purchasesTable.subscription}->>'kind' IN ('checkout', 'renewal', 'prepaid_shipment')`
                )
            )
            .limit(1);
        return row !== undefined;
    }

    /** Whether another order of the webhook already counted a payment for this provider charge. */
    async hasCountedCharge(params: {
        webhookId: number;
        chargeId: string;
        excludePurchaseId: string;
    }): Promise<boolean> {
        const [row] = await db
            .select({ id: purchasesTable.id })
            .from(purchasesTable)
            .where(
                and(
                    eq(purchasesTable.webhookId, params.webhookId),
                    ne(purchasesTable.id, params.excludePurchaseId),
                    sql`${purchasesTable.subscription}->>'state' = 'resolved'`,
                    sql`${purchasesTable.subscription}->>'kind' IN ('checkout', 'renewal')`,
                    sql`${purchasesTable.subscription}->'chargeIds' @> ${JSON.stringify([params.chargeId])}::jsonb`
                )
            )
            .limit(1);
        return row !== undefined;
    }

    /** The customer's latest resolved subscription orders with a known identity, latest first. */
    async findLinkedSubscriptionOrders(params: {
        webhookId: number;
        externalCustomerId: string;
    }): Promise<PurchaseSelect[]> {
        return db
            .select()
            .from(purchasesTable)
            .where(
                and(
                    eq(purchasesTable.webhookId, params.webhookId),
                    eq(
                        purchasesTable.externalCustomerId,
                        params.externalCustomerId
                    ),
                    isNotNull(purchasesTable.identityGroupId),
                    sql`${purchasesTable.subscription}->>'state' = 'resolved'`,
                    sql`${purchasesTable.subscription}->>'kind' IN ('checkout', 'renewal', 'prepaid_shipment')`
                )
            )
            .orderBy(desc(purchasesTable.createdAt))
            .limit(MAX_LINKED_ORDERS);
    }

    async findWebhooksByIds(ids: number[]): Promise<MerchantWebhook[]> {
        if (ids.length === 0) return [];
        return db
            .select()
            .from(merchantWebhooksTable)
            .where(inArray(merchantWebhooksTable.id, ids));
    }

    async setSubscriptionConnection(
        merchantId: string,
        connection: {
            provider: SubscriptionProvider;
            credentials: string;
        }
    ): Promise<void> {
        await db
            .update(merchantWebhooksTable)
            .set({
                subscriptionProvider: connection.provider,
                subscriptionCredentials: connection.credentials,
            })
            .where(eq(merchantWebhooksTable.merchantId, merchantId));
    }

    /** No-op when the stored credentials differ from `expected`: the merchant reconnected meanwhile. */
    async setSubscriptionCredentials(
        merchantId: string,
        expected: string,
        credentials: string
    ): Promise<void> {
        await db
            .update(merchantWebhooksTable)
            .set({ subscriptionCredentials: credentials })
            .where(
                and(
                    eq(merchantWebhooksTable.merchantId, merchantId),
                    eq(merchantWebhooksTable.subscriptionCredentials, expected)
                )
            );
    }
}
