import { eventEmitter, log } from "@backend-infrastructure";
import {
    type PurchaseRepository,
    type PurchaseSubscription,
    resolveLineTotal,
} from "../domain/purchases";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import type { PurchasePayload } from "../domain/rewards/types";
import { purchaseExternalEventId } from "../domain/rewards/utils";
import {
    isWithheld,
    toInteractionSubscription,
} from "./subscriptionInteraction";
import { writeInteractionSubscription } from "./writeInteractionSubscription";

type PurchaseInteractionParams = {
    purchaseId: string;
    externalId: string;
    externalCustomerId: string;
    totalPrice: string;
    currencyCode: string;
    items: {
        externalId: string;
        name: string;
        quantity: number;
        price: string;
        sku?: string | null;
        /** Amount actually paid for the line; `price * quantity` when absent. */
        totalPrice?: string | null;
    }[];
    identityGroupId: string;
    merchantId: string;
    /**
     * When `true`, the interaction is born already cancelled (e.g. the source
     * purchase arrived as `refunded`/`cancelled`, or a late SDK claim landed
     * on a purchase that was refunded in the meantime). The reward calculator
     * skips cancelled interactions, so no rewards will ever be minted from
     * them — we still create the row for audit/idempotency.
     */
    cancelled?: boolean;
    /** Resolution state of the order: copied into the payload, and a withheld order is born closed. */
    subscription?: PurchaseSubscription | null;
    /** Backdates a subscription order's interaction to its order, so cycle order and `paidAt` follow the payment, not the moment it was claimed or resolved. */
    createdAt?: Date;
    /** The platform's order time: preferred over `createdAt`, the receipt time. */
    orderedAt?: Date | null;
};

/**
 * Shared logic for creating a purchase interaction log entry.
 *
 * Used by both PurchaseWebhookOrchestrator (claim-first path)
 * and PurchaseLinkingOrchestrator (late-claim path) to ensure
 * consistent interaction creation regardless of arrival order.
 */
export class PurchaseInteractionCreator {
    constructor(
        private readonly interactionLogRepository: InteractionLogRepository,
        private readonly purchaseRepository: PurchaseRepository
    ) {}

    /**
     * Build a purchase payload and create an idempotent interaction log.
     * Emits `newInteraction` only when a fresh, non-cancelled interaction is
     * created (cancelled interactions never produce rewards, so waking the
     * reward cron is wasted work).
     * @returns The interaction log ID, or null if it already existed (duplicate).
     */
    async create(params: PurchaseInteractionParams): Promise<string | null> {
        const payload: PurchasePayload = {
            orderId: params.externalId,
            externalCustomerId: params.externalCustomerId,
            amount: Number(params.totalPrice),
            currency: params.currencyCode,
            items: params.items.map((item) => ({
                productId: item.externalId,
                name: item.name,
                quantity: item.quantity,
                unitPrice: Number(item.price),
                totalPrice: resolveLineTotal(item),
                sku: item.sku ?? undefined,
            })),
            purchaseId: params.purchaseId,
            subscription: toInteractionSubscription(params.subscription),
        };

        const withheld = isWithheld(params.subscription);
        const externalEventId = purchaseExternalEventId(params.externalId);
        const interactionLog =
            await this.interactionLogRepository.createIdempotent({
                type: "purchase",
                identityGroupId: params.identityGroupId,
                merchantId: params.merchantId,
                externalEventId,
                payload,
                cancelledAt: params.cancelled ? new Date() : null,
                processedAt: withheld ? new Date() : null,
                createdAt: params.subscription
                    ? (params.orderedAt ?? params.createdAt)
                    : undefined,
            });

        if (!interactionLog) {
            log.debug(
                { purchaseId: params.purchaseId, externalEventId },
                "Duplicate purchase interaction, skipping"
            );
            return null;
        }

        if (params.subscription?.state === "pending") {
            await this.syncResolvedSubscription(
                interactionLog.id,
                params.purchaseId
            );
        }
        if (!(params.cancelled || withheld)) {
            eventEmitter.emit("newInteraction");
        }

        log.info(
            {
                purchaseId: params.purchaseId,
                identityGroupId: params.identityGroupId,
                interactionLogId: interactionLog.id,
                cancelled: params.cancelled === true,
            },
            params.cancelled
                ? "Purchase interaction created (cancelled — source purchase refunded/cancelled)"
                : "Purchase interaction created"
        );

        return interactionLog.id;
    }

    /** The resolver may have answered between the caller reading the order and this insert. */
    private async syncResolvedSubscription(
        interactionId: string,
        purchaseId: string
    ): Promise<void> {
        const [current] = await this.purchaseRepository.findByIds([purchaseId]);
        if (
            !current?.subscription ||
            current.subscription.state === "pending"
        ) {
            return;
        }
        await writeInteractionSubscription(
            this.interactionLogRepository,
            interactionId,
            { ...current, subscription: current.subscription }
        );
    }
}
