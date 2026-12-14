import type { PurchaseSubscription } from "../domain/purchases";
import type { InteractionSubscription } from "../domain/rewards/types";

/**
 * The block a purchase interaction carries for its order's resolution state.
 * `none` orders carry nothing: they proceed as plain purchases. A free-trial or
 * fully discounted cycle is resolved but not `counted`, so it opens no plan.
 */
export function toInteractionSubscription(
    subscription: PurchaseSubscription | null | undefined
): InteractionSubscription | undefined {
    if (!subscription) return undefined;
    if (subscription.state === "pending") return { state: "pending" };
    if (subscription.state !== "resolved") return undefined;

    const merchandiseAmount = subscription.merchandiseAmount ?? 0;
    const providerSubscriptionIds = subscription.providerSubscriptionIds ?? [];
    switch (subscription.kind) {
        case "checkout":
        case "renewal":
            return {
                state: "resolved",
                kind: subscription.kind,
                cyclesCovered: subscription.cyclesCovered ?? 1,
                merchandiseAmount,
                counted: merchandiseAmount > 0,
                providerSubscriptionIds,
            };
        case "prepaid_shipment":
            return {
                state: "resolved",
                kind: "renewal",
                cyclesCovered: 0,
                merchandiseAmount: 0,
                counted: false,
                providerSubscriptionIds,
            };
        case "none":
        case undefined:
            return undefined;
        default:
            // A kind added later must choose its block here: no block means a plain purchase reward.
            return subscription.kind satisfies never;
    }
}

/**
 * Orders that never earn a purchase reward: a prepaid shipment, and an order
 * that may be a renewal the provider could not classify. Only an order that
 * waited on a selling plan alone falls back to a plain purchase.
 */
export function isWithheld(
    subscription: PurchaseSubscription | null | undefined
): boolean {
    if (!subscription) return false;
    if (subscription.state === "resolved") {
        return subscription.kind === "prepaid_shipment";
    }
    return (
        subscription.state === "unresolved" &&
        subscription.candidate !== "selling_plan"
    );
}
