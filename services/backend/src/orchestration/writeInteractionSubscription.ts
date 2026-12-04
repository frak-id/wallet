import { eventEmitter } from "@backend-infrastructure";
import type { PurchaseSubscription } from "../domain/purchases";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import {
    isWithheld,
    toInteractionSubscription,
} from "./subscriptionInteraction";

/**
 * Carries an order's resolution onto its waiting interaction: withheld orders
 * close with no reward, any other lets the reward cron pick it up.
 * @returns Whether the interaction was still unprocessed and took the update.
 */
export async function writeInteractionSubscription(
    repository: InteractionLogRepository,
    interactionId: string,
    subscription: PurchaseSubscription
): Promise<boolean> {
    const withheld = isWithheld(subscription);
    const updated = await repository.setPurchaseSubscription(
        interactionId,
        toInteractionSubscription(subscription) ?? null,
        { close: withheld }
    );
    if (updated && !withheld) eventEmitter.emit("newInteraction");
    return updated;
}
