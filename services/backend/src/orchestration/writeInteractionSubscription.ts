import { eventEmitter, type PgRunner } from "@backend-infrastructure";
import type { PurchaseSubscription } from "../domain/purchases";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import {
    isWithheld,
    toInteractionSubscription,
} from "./subscriptionInteraction";

type OrderState = {
    subscription: PurchaseSubscription;
    orderedAt: Date | null;
    createdAt: Date | null;
};

/**
 * Carries an order's subscription state onto its interaction: withheld orders
 * close with no reward, a pending one waits, any other lets the reward cron pick it up.
 * @returns Whether the interaction took the update: see `setPurchaseSubscription`.
 */
export async function writeInteractionSubscription(
    repository: InteractionLogRepository,
    interactionId: string,
    order: OrderState,
    options: { reopen?: boolean; runner?: PgRunner } = {}
): Promise<boolean> {
    const withheld = isWithheld(order.subscription);
    const updated = await repository.setPurchaseSubscription(
        interactionId,
        toInteractionSubscription(order.subscription) ?? null,
        {
            ...options,
            close: withheld,
            orderedAt: order.orderedAt ?? order.createdAt,
        }
    );
    const rewardable = !withheld && order.subscription.state !== "pending";
    // Inside a transaction the write is not visible yet: the caller's own run picks it up.
    if (updated && rewardable && !options.runner) {
        eventEmitter.emit("newInteraction");
    }
    return updated;
}
