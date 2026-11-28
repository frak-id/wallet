import { log } from "@backend-infrastructure/external/logger";
import type {
    RechargeClient,
    RechargeLookup,
    RechargeOrder,
} from "@backend-infrastructure/integrations/recharge";
import {
    type ResolvedSubscriptionOrder,
    SubscriptionAuthError,
    type SubscriptionOrderRef,
    SubscriptionRateLimitError,
    type SubscriptionResolver,
    SubscriptionUnavailableError,
    type TokenCheck,
} from "./types";

const SUBSCRIPTION_LINE = "subscription";

/** What pays the most wins when one Shopify order is split into several Recharge orders. */
const KIND_STRENGTH: Record<ResolvedSubscriptionOrder["kind"], number> = {
    none: 0,
    prepaid_shipment: 1,
    renewal: 2,
    checkout: 3,
};

/** Credential, throttling and availability failures stop the resolution; the job decides what to retry. */
function assertUsable<T>(
    lookup: RechargeLookup<T>
): asserts lookup is Exclude<
    RechargeLookup<T>,
    { kind: "unauthorized" | "rate_limited" | "unavailable" }
> {
    if (lookup.kind === "unauthorized") throw new SubscriptionAuthError();
    if (lookup.kind === "rate_limited") {
        throw new SubscriptionRateLimitError(lookup.retryAfterMs);
    }
    if (lookup.kind === "unavailable") throw new SubscriptionUnavailableError();
}

function toAmount(value: string | null | undefined): number {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function unique(values: string[]): string[] {
    return [...new Set(values)];
}

function subscriptionIds(order: RechargeOrder): string[] {
    return unique(
        (order.line_items ?? [])
            .filter(
                (line) =>
                    line.purchase_item_id != null &&
                    line.purchase_item_type?.toLowerCase() === SUBSCRIPTION_LINE
            )
            .map((line) => String(line.purchase_item_id))
    );
}

function chargeIdOf(order: RechargeOrder): string | null {
    const id = order.charge?.id;
    return id == null ? null : String(id);
}

/** Charge interval over order interval: how many cycles one prepaid charge pays for. */
function prepaidRatio(subscription: {
    order_interval_frequency?: number | string | null;
    charge_interval_frequency?: number | string | null;
}): number {
    const order = Number(subscription.order_interval_frequency);
    const charge = Number(subscription.charge_interval_frequency);
    // TODO(spike): confirm the prepaid ratio is charge_interval_frequency / order_interval_frequency, as it stood at charge time
    if (!(order > 0 && charge > 0)) return 1;
    return Math.max(1, Math.round(charge / order));
}

/** Several orders of one Shopify order: ids merged, amounts summed, strongest kind, longest prepaid span. */
function merge(
    readings: ResolvedSubscriptionOrder[]
): ResolvedSubscriptionOrder {
    const subscribed = readings.filter((reading) => reading.kind !== "none");
    const kind = subscribed.reduce<ResolvedSubscriptionOrder["kind"]>(
        (strongest, reading) =>
            KIND_STRENGTH[reading.kind] > KIND_STRENGTH[strongest]
                ? reading.kind
                : strongest,
        "none"
    );
    const amount = subscribed.reduce(
        (sum, reading) => sum + reading.merchandiseAmount,
        0
    );
    return {
        kind,
        providerSubscriptionIds: unique(
            subscribed.flatMap((reading) => reading.providerSubscriptionIds)
        ),
        chargeIds: unique(subscribed.flatMap((reading) => reading.chargeIds)),
        cyclesCovered: Math.max(
            0,
            ...subscribed.map((reading) => reading.cyclesCovered)
        ),
        merchandiseAmount: Math.round(amount * 100) / 100,
    };
}

export class RechargeSubscriptionResolver implements SubscriptionResolver {
    readonly provider = "recharge" as const;

    constructor(private readonly client: RechargeClient) {}

    verifyToken(token: string): Promise<TokenCheck> {
        return this.client.checkToken(token);
    }

    async resolve(
        order: SubscriptionOrderRef,
        token: string
    ): Promise<ResolvedSubscriptionOrder | "retry"> {
        // TODO(spike): confirm GET /orders?external_order_id= finds the Shopify order, and how long after the webhook
        const lookup = await this.client.findOrdersByExternalId(
            order.externalId,
            token
        );
        assertUsable(lookup);
        if (lookup.kind !== "found") return "retry";

        const readings: ResolvedSubscriptionOrder[] = [];
        const ordered = [...lookup.value].sort(
            (a, b) => Number(a.id) - Number(b.id)
        );
        for (const rechargeOrder of ordered) {
            readings.push(await this.readOrder(rechargeOrder, order, token));
        }
        return merge(readings);
    }

    private async readOrder(
        order: RechargeOrder,
        ref: SubscriptionOrderRef,
        token: string
    ): Promise<ResolvedSubscriptionOrder> {
        const providerSubscriptionIds = subscriptionIds(order);
        if (providerSubscriptionIds.length === 0) {
            return {
                kind: "none",
                providerSubscriptionIds,
                chargeIds: [],
                cyclesCovered: 0,
                merchandiseAmount: 0,
            };
        }

        const chargeId = chargeIdOf(order);
        const chargeIds = chargeId ? [chargeId] : [];
        // The docs name `subtotal_price` as the sum of line items less discounts.
        const subtotal = toAmount(order.subtotal_price);
        const recurring = order.type?.toLowerCase() === "recurring";
        const prepaid = order.is_prepaid === true;

        // TODO(spike): confirm a prepaid shipment is a recurring prepaid order on a charge already paid
        if (
            recurring &&
            prepaid &&
            (subtotal === 0 ||
                (chargeId !== null && (await ref.isChargeCounted(chargeId))))
        ) {
            return {
                kind: "prepaid_shipment",
                providerSubscriptionIds,
                chargeIds,
                cyclesCovered: 0,
                merchandiseAmount: 0,
            };
        }

        const cyclesCovered = prepaid
            ? await this.prepaidCycles(providerSubscriptionIds[0], token)
            : 1;

        return {
            kind: recurring ? "renewal" : "checkout",
            providerSubscriptionIds,
            chargeIds,
            cyclesCovered,
            merchandiseAmount: sameCurrency(order.currency, ref.currencyCode)
                ? subtotal
                : 0,
        };
    }

    private async prepaidCycles(
        subscriptionId: string | undefined,
        token: string
    ): Promise<number> {
        if (!subscriptionId) return 1;
        const lookup = await this.client.getSubscription(subscriptionId, token);
        // The token passed the orders call: a refusal here is a missing scope, not a dead connection.
        if (lookup.kind === "unauthorized") {
            log.warn(
                { subscriptionId },
                "Recharge token cannot read subscriptions, counting one cycle"
            );
            return 1;
        }
        assertUsable(lookup);
        return lookup.kind === "found" ? prepaidRatio(lookup.value) : 1;
    }
}

/** An amount in another currency than the interaction's is not comparable, so it earns nothing. */
function sameCurrency(
    rechargeCurrency: string | null | undefined,
    orderCurrency: string
): boolean {
    // TODO(spike): confirm whether Recharge's `currency` is the shop or the presentment currency (Shopify Markets) before trusting this comparison
    if (!rechargeCurrency) return true;
    const same = rechargeCurrency.toUpperCase() === orderCurrency.toUpperCase();
    if (!same) {
        log.warn(
            { rechargeCurrency, orderCurrency },
            "Recharge and Shopify disagree on the order currency"
        );
    }
    return same;
}
