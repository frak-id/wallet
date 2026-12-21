import type { PurchaseSubscription } from "../../../../domain/purchases";
import {
    type ShopifyOrderUpdateWebhookDto,
    shopifyNoteAttributes,
} from "../../../../domain/purchases/dto/ShopifyWebhook";

type Order = Pick<
    ShopifyOrderUpdateWebhookDto,
    "line_items" | "note_attributes" | "source_name" | "tags"
>;

// The body is parsed without a schema: a signal field of another type than Shopify documents is no signal, never an error that would block the order.
// TODO(spike): refine this signal set on real dev-store payloads, including whether linked orders with no signal need a provider check
// Shopify suffixes the value per contract flow (`subscription_contract_checkout_one`).
const RENEWAL_SOURCE_NAME = "subscription_contract";
const PROVIDER_NOTE_PREFIX = "rc_";
// Recharge tags, compared lowercased.
const RECURRING_ORDER_TAG = "subscription recurring order";
const SUBSCRIPTION_TAGS = [
    "subscription",
    "subscription first order",
    "prepaid",
];

/**
 * Certain signal only, so it may skip attribution for any merchant, provider or
 * not: a false positive would stop a real purchase from being attributed, so
 * provider note attributes and tags never qualify.
 */
export function hasRenewalSignal(order: Pick<Order, "source_name">): boolean {
    const source = order.source_name;
    if (typeof source !== "string") return false;
    return (
        source === RENEWAL_SOURCE_NAME ||
        source.startsWith(`${RENEWAL_SOURCE_NAME}_`)
    );
}

/** Shopify sends the tags as one comma-separated string. */
function orderTags(order: Pick<Order, "tags">): Set<string> {
    const tags: unknown = order.tags;
    return new Set(
        (typeof tags === "string" ? tags : "")
            .split(",")
            .map((tag) => tag.trim().toLowerCase())
            .filter((tag) => tag.length > 0)
    );
}

function hasProviderNote(order: Pick<Order, "note_attributes">): boolean {
    return shopifyNoteAttributes(order).some((attribute) =>
        attribute.name.startsWith(PROVIDER_NOTE_PREFIX)
    );
}

/** A null id does not cancel an allocation: either one marks the line. */
function hasSellingPlan(order: Pick<Order, "line_items">): boolean {
    return order.line_items.some(
        (line) =>
            line.selling_plan_id != null || line.selling_plan_allocation != null
    );
}

/** Which signal marked the order, logged when it comes too late to hold it. */
export type SubscriptionSignal =
    | "renewal_source"
    | "recurring_order_tag"
    | "provider_note"
    | "known_subscriber"
    | "selling_plan"
    | "subscription_tag";

type SignalParams = {
    provider: string | null;
    order: Order;
    renewalSignal: boolean;
    hasKnownSubscriber: () => Promise<boolean>;
};

async function strongSignal(
    params: SignalParams,
    tags: Set<string>
): Promise<SubscriptionSignal | undefined> {
    if (params.renewalSignal) return "renewal_source";
    if (tags.has(RECURRING_ORDER_TAG)) return "recurring_order_tag";
    if (hasProviderNote(params.order)) return "provider_note";
    if (await params.hasKnownSubscriber()) return "known_subscriber";
    return undefined;
}

function weakSignal(
    order: Order,
    tags: Set<string>
): SubscriptionSignal | undefined {
    if (hasSellingPlan(order)) return "selling_plan";
    if (SUBSCRIPTION_TAGS.some((tag) => tags.has(tag))) {
        return "subscription_tag";
    }
    return undefined;
}

/**
 * Marks an order the provider must classify before it can be rewarded. A strong
 * signal (renewal source, recurring-order tag, provider note, known subscriber)
 * makes it a possible renewal, never rewarded as a plain purchase; a weak one
 * (selling plan, subscription tag) only waits for the answer. Merchants without
 * a provider are untouched.
 */
export async function pendingSubscription(
    params: SignalParams
): Promise<
    | { subscription: PurchaseSubscription; signal: SubscriptionSignal }
    | undefined
> {
    if (!params.provider) return undefined;

    const tags = orderTags(params.order);
    const strong = await strongSignal(params, tags);
    const signal = strong ?? weakSignal(params.order, tags);
    if (!signal) return undefined;
    return {
        signal,
        subscription: {
            state: "pending",
            attempts: 0,
            nextAttemptAt: null,
            candidate: strong ? "possible_renewal" : "selling_plan",
        },
    };
}
