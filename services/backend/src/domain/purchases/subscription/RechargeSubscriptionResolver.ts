import { log } from "@backend-infrastructure/external/logger";
import type {
    RechargeClient,
    RechargeLookup,
    RechargeOrder,
    RechargeSubscription,
} from "@backend-infrastructure/integrations/recharge";
import {
    type ResolvedSubscriptionOrder,
    type SubscriptionAnswer,
    SubscriptionAuthError,
    type SubscriptionLookupScope,
    type SubscriptionOrderRef,
    SubscriptionRateLimitError,
    type SubscriptionResolver,
    SubscriptionUnavailableError,
    type TokenCheck,
} from "./types";

const SUBSCRIPTION_LINE = "subscription";
// TODO(spike): confirm these are the only values of purchase_item_type
const LINE_TYPES = new Set([SUBSCRIPTION_LINE, "onetime"]);

/** What pays the most wins when one Shopify order is split into several Recharge orders. */
const KIND_STRENGTH: Record<ResolvedSubscriptionOrder["kind"], number> = {
    none: 0,
    prepaid_shipment: 1,
    renewal: 2,
    checkout: 3,
};

const INCOMPLETE = { outcome: "incomplete" } as const;

/** Credential, throttling, availability and truncation failures stop the whole batch; the job decides what to retry. */
function assertFound<T>(
    lookup: RechargeLookup<T>
): asserts lookup is Extract<RechargeLookup<T>, { kind: "found" }> {
    if (lookup.kind === "unauthorized") throw new SubscriptionAuthError();
    if (lookup.kind === "rate_limited") {
        throw new SubscriptionRateLimitError(lookup.retryAfterMs);
    }
    if (lookup.kind !== "found") throw new SubscriptionUnavailableError();
}

const ORDER_TYPES = new Set(["checkout", "recurring"]);

/** A line of an unknown type, or a subscription line that names no subscription: dropping it could read a subscription order as a plain one. */
function hasUnreadableLine(order: RechargeOrder): boolean {
    return (order.line_items ?? []).some((line) => {
        const type = line.purchase_item_type?.toLowerCase() ?? "";
        return (
            !LINE_TYPES.has(type) ||
            (type === SUBSCRIPTION_LINE && line.purchase_item_id == null)
        );
    });
}

type ClassificationFields = {
    recurring: boolean;
    subtotal: number;
};

/** What decides the kind and the amount; `subtotal_price` is the line items less discounts, and `"0.00"` is a real, fully discounted cycle. */
function classificationFields(
    order: RechargeOrder
): ClassificationFields | null {
    const type = order.type?.toLowerCase() ?? "";
    const subtotal = order.subtotal_price?.trim()
        ? Number(order.subtotal_price)
        : Number.NaN;
    if (
        !ORDER_TYPES.has(type) ||
        !Array.isArray(order.line_items) ||
        hasUnreadableLine(order) ||
        !(Number.isFinite(subtotal) && subtotal >= 0)
    ) {
        return null;
    }
    return { recurring: type === "recurring", subtotal };
}

function unique(values: string[]): string[] {
    return [...new Set(values)];
}

function subscriptionIds(order: RechargeOrder): string[] {
    return unique(
        (order.line_items ?? [])
            .filter(
                (line) =>
                    line.purchase_item_type?.toLowerCase() === SUBSCRIPTION_LINE
            )
            .map((line) => String(line.purchase_item_id))
    );
}

function chargeIdOf(order: RechargeOrder): string | null {
    const id = order.charge?.id;
    return id == null ? null : String(id);
}

/** Charge interval over order interval: how many cycles one prepaid charge pays for, or null without both. */
function prepaidRatio(subscription: RechargeSubscription): number | null {
    const order = Number(subscription.order_interval_frequency);
    const charge = Number(subscription.charge_interval_frequency);
    // TODO(spike): confirm the prepaid ratio is charge_interval_frequency / order_interval_frequency, as it stood at charge time
    if (!(order > 0 && charge > 0)) return null;
    const ratio = charge / order;
    return Number.isInteger(ratio) ? ratio : null;
}

/** The longest span among the order's subscriptions, read from those Recharge inlined; null if one is unreadable. */
function prepaidSpan(
    order: RechargeOrder,
    subscriptionIds: string[]
): number | null {
    const inline = new Map(
        (order.include?.subscriptions ?? []).map((subscription) => [
            String(subscription.id),
            subscription,
        ])
    );
    let span = 0;
    for (const id of subscriptionIds) {
        const subscription = inline.get(id);
        const ratio = subscription ? prepaidRatio(subscription) : null;
        if (ratio === null) return null;
        span = Math.max(span, ratio);
    }
    return span;
}

/**
 * Whether `orderId` is the earliest processed order of its charge, the one
 * the charge was paid with; null when the listing cannot tell.
 */
function isEarliestProcessed(
    siblings: RechargeOrder[],
    orderId: string
): boolean | null {
    // TODO(spike): confirm a prepaid charge is paid with its earliest processed order, and its queued shipments carry scheduled_at but no processed_at
    if (!siblings.some((sibling) => String(sibling.id) === orderId))
        return null;
    let earliest: { id: string; at: number } | null = null;
    let tied = false;
    for (const sibling of siblings) {
        const id = String(sibling.id);
        const at = Date.parse(sibling.processed_at ?? "");
        if (Number.isNaN(at)) {
            if (id === orderId || !sibling.scheduled_at) return null;
            continue;
        }
        if (!earliest || at < earliest.at) {
            earliest = { id, at };
            tied = false;
        } else if (at === earliest.at) {
            tied = true;
        }
    }
    if (!earliest || tied) return null;
    return earliest.id === orderId;
}

/** Lookups a batch shares: a charge's orders are listed once, whichever of them asks first. */
type BatchLookups = {
    token: string;
    scope: SubscriptionLookupScope;
    charges: Map<string, Promise<RechargeLookup<RechargeOrder[]>>>;
};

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

    async resolveBatch(
        orders: SubscriptionOrderRef[],
        token: string,
        scope: SubscriptionLookupScope
    ): Promise<Map<string, SubscriptionAnswer>> {
        // TODO(spike): confirm GET /orders?external_order_ids= finds the Shopify order, and how long after the webhook
        const lookup = await this.client.findOrdersByExternalIds(
            orders.map((order) => order.externalId),
            token,
            scope
        );
        assertFound(lookup);

        const batch: BatchLookups = { token, scope, charges: new Map() };
        const answers = new Map<string, SubscriptionAnswer>();
        for (const ref of orders) {
            const found = lookup.value.get(ref.externalId);
            answers.set(
                ref.externalId,
                found
                    ? await this.classify(found, ref, batch)
                    : { outcome: "unknown" }
            );
        }
        return answers;
    }

    private async classify(
        rechargeOrders: RechargeOrder[],
        ref: SubscriptionOrderRef,
        batch: BatchLookups
    ): Promise<SubscriptionAnswer> {
        const readings: ResolvedSubscriptionOrder[] = [];
        const ordered = [...rechargeOrders].sort(
            (a, b) => Number(a.id) - Number(b.id)
        );
        for (const rechargeOrder of ordered) {
            const reading = await this.readOrder(rechargeOrder, ref, batch);
            if (reading.outcome !== "resolved") return reading;
            readings.push(reading.order);
        }
        return { outcome: "resolved", order: merge(readings) };
    }

    private async readOrder(
        order: RechargeOrder,
        ref: SubscriptionOrderRef,
        batch: BatchLookups
    ): Promise<SubscriptionAnswer> {
        const fields = classificationFields(order);
        if (!fields) {
            log.warn(
                { rechargeOrderId: order.id },
                "Recharge order lacks a field its classification needs"
            );
            return INCOMPLETE;
        }
        const { recurring, subtotal } = fields;
        const providerSubscriptionIds = subscriptionIds(order);
        if (providerSubscriptionIds.length === 0) {
            return resolved({
                kind: "none",
                providerSubscriptionIds,
                chargeIds: [],
                cyclesCovered: 0,
                merchandiseAmount: 0,
            });
        }

        if (!sameCurrency(order.currency, ref.currencyCode)) {
            return {
                outcome: "currency_mismatch",
                providerCurrency: order.currency ?? null,
                orderCurrency: ref.currencyCode,
            };
        }

        const chargeId = chargeIdOf(order);
        const paid = {
            providerSubscriptionIds,
            chargeIds: chargeId ? [chargeId] : [],
        };
        const kind = recurring ? "renewal" : "checkout";
        if (order.is_prepaid !== true) {
            return resolved({
                ...paid,
                kind,
                cyclesCovered: 1,
                merchandiseAmount: subtotal,
            });
        }

        if (recurring) {
            const charging = await this.isChargingOrder(
                order,
                chargeId,
                ref,
                batch
            );
            if (charging === null) return INCOMPLETE;
            if (!charging) {
                return resolved({
                    ...paid,
                    kind: "prepaid_shipment",
                    cyclesCovered: 0,
                    merchandiseAmount: 0,
                });
            }
        }
        const cyclesCovered = prepaidSpan(order, providerSubscriptionIds);
        if (cyclesCovered === null) return INCOMPLETE;
        return resolved({
            ...paid,
            kind,
            cyclesCovered,
            merchandiseAmount: subtotal,
        });
    }

    /** A recurring prepaid order is a payment only if its charge was paid with it; any other is a shipment of that charge. */
    private async isChargingOrder(
        order: RechargeOrder,
        chargeId: string | null,
        ref: SubscriptionOrderRef,
        batch: BatchLookups
    ): Promise<boolean | null> {
        if (chargeId === null) return null;
        if (await ref.isChargeCounted(chargeId)) return false;
        let siblings = batch.charges.get(chargeId);
        if (!siblings) {
            siblings = this.client.findOrdersByChargeId(
                chargeId,
                batch.token,
                batch.scope
            );
            batch.charges.set(chargeId, siblings);
        }
        const lookup = await siblings;
        assertFound(lookup);
        const charging = isEarliestProcessed(lookup.value, String(order.id));
        if (charging === null) {
            log.warn(
                { chargeId, rechargeOrderId: order.id },
                "Recharge charge does not tell which order paid it"
            );
        }
        return charging;
    }
}

function resolved(order: ResolvedSubscriptionOrder): SubscriptionAnswer {
    return { outcome: "resolved", order };
}

/** An amount in another currency than the order's, or in none, cannot be compared: an operator decides. */
function sameCurrency(
    rechargeCurrency: string | null | undefined,
    orderCurrency: string
): boolean {
    // TODO(spike): confirm whether Recharge's `currency` is the shop or the presentment currency (Shopify Markets) before trusting this comparison
    return rechargeCurrency?.toUpperCase() === orderCurrency.toUpperCase();
}
