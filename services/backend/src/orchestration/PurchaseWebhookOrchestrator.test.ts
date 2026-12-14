import { log } from "@backend-infrastructure";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PurchaseWebhookOrchestrator } from "./PurchaseWebhookOrchestrator";

vi.mock("@backend-infrastructure", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const CLAIMING_GROUP = "claiming-group";

const purchase = {
    webhookId: 1,
    externalId: "order-1",
    externalCustomerId: "cust-1",
    purchaseToken: "token-1",
    status: "confirmed" as const,
    totalPrice: "180.00",
    currencyCode: "EUR",
};

// Two lines of one variant: what the repository merges before it stores them.
const duplicatedVariant = [
    {
        externalId: "product-1",
        price: "60",
        name: "Shoe",
        title: "Shoe",
        quantity: 2,
        totalPrice: "120",
        sku: "A-S",
        imageUrl: null,
    },
    {
        externalId: "product-1",
        price: "60",
        name: "Shoe",
        title: "Shoe",
        quantity: 3,
        totalPrice: "180",
        sku: "A-S",
        imageUrl: null,
    },
];

const mergedVariant = [
    {
        externalId: "product-1",
        price: "60",
        name: "Shoe",
        title: "Shoe",
        quantity: 5,
        totalPrice: "300",
        sku: "A-S",
        imageUrl: null,
    },
];

function makeOrchestrator() {
    const purchaseRepository = {
        upsertWithItems: vi.fn().mockResolvedValue({
            purchaseId: "purchase-1",
            items: mergedVariant,
        }),
    };
    const purchaseClaimRepository = {
        findByPurchaseKey: vi.fn().mockResolvedValue(null),
        delete: vi.fn(),
    };
    const purchaseInteractionCreator = { create: vi.fn() };
    const identityOrchestrator = {
        resolveAndAssociate: vi
            .fn()
            .mockResolvedValue({ finalGroupId: CLAIMING_GROUP }),
    };
    const rewardLifecycleOrchestrator = { cancelForRefund: vi.fn() };

    const orchestrator = new PurchaseWebhookOrchestrator(
        purchaseRepository as never,
        purchaseClaimRepository as never,
        purchaseInteractionCreator as never,
        identityOrchestrator as never,
        rewardLifecycleOrchestrator as never
    );

    return {
        orchestrator,
        purchaseRepository,
        purchaseClaimRepository,
        purchaseInteractionCreator,
    };
}

describe("PurchaseWebhookOrchestrator", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("creates the interaction from the merged items, not the raw webhook lines", async () => {
        const {
            orchestrator,
            purchaseClaimRepository,
            purchaseInteractionCreator,
        } = makeOrchestrator();
        purchaseClaimRepository.findByPurchaseKey.mockResolvedValue({
            id: "claim-1",
            claimingIdentityGroupId: CLAIMING_GROUP,
        });

        await orchestrator.upsertPurchase({
            purchase,
            purchaseItems: duplicatedVariant as never,
            merchantId: MERCHANT_ID,
        });

        expect(purchaseInteractionCreator.create).toHaveBeenCalledWith(
            expect.objectContaining({ items: mergedVariant })
        );
    });

    it("creates the interaction from the merged items on the cart-attribute path", async () => {
        const { orchestrator, purchaseInteractionCreator } = makeOrchestrator();

        await orchestrator.upsertPurchase({
            purchase,
            purchaseItems: duplicatedVariant as never,
            merchantId: MERCHANT_ID,
            clientId: "anon-1",
        });

        expect(purchaseInteractionCreator.create).toHaveBeenCalledWith(
            expect.objectContaining({ items: mergedVariant })
        );
    });

    it("carries the stored subscription state into the interaction", async () => {
        const { orchestrator, purchaseRepository, purchaseInteractionCreator } =
            makeOrchestrator();
        const pending = {
            state: "pending",
            attempts: 0,
            nextAttemptAt: null,
        };
        purchaseRepository.upsertWithItems.mockResolvedValue({
            purchaseId: "purchase-1",
            items: mergedVariant,
            subscription: pending,
        });

        await orchestrator.upsertPurchase({
            purchase,
            purchaseItems: [] as never,
            merchantId: MERCHANT_ID,
            clientId: "anon-1",
        });

        expect(purchaseInteractionCreator.create).toHaveBeenCalledWith(
            expect.objectContaining({ subscription: pending })
        );
    });

    it("dates the interaction at the stored order, not at the claim", async () => {
        const { orchestrator, purchaseRepository, purchaseInteractionCreator } =
            makeOrchestrator();
        const createdAt = new Date("2026-11-20T10:00:00Z");
        purchaseRepository.upsertWithItems.mockResolvedValue({
            purchaseId: "purchase-1",
            items: mergedVariant,
            subscription: {
                state: "pending",
                attempts: 0,
                nextAttemptAt: null,
            },
            createdAt,
        });

        await orchestrator.upsertPurchase({
            purchase,
            purchaseItems: [] as never,
            merchantId: MERCHANT_ID,
            clientId: "anon-1",
        });

        expect(purchaseInteractionCreator.create).toHaveBeenCalledWith(
            expect.objectContaining({ createdAt })
        );
    });

    it.each([
        ["claim", undefined],
        ["cart-attribute", "anon-1"],
    ])(
        "hands the stored order time to the interaction on the %s path",
        async (_, clientId) => {
            const {
                orchestrator,
                purchaseRepository,
                purchaseClaimRepository,
                purchaseInteractionCreator,
            } = makeOrchestrator();
            const orderedAt = new Date("2026-11-19T08:00:00Z");
            purchaseClaimRepository.findByPurchaseKey.mockResolvedValue(
                clientId
                    ? null
                    : { id: "claim-1", claimingIdentityGroupId: CLAIMING_GROUP }
            );
            purchaseRepository.upsertWithItems.mockResolvedValue({
                purchaseId: "purchase-1",
                items: mergedVariant,
                subscription: null,
                createdAt: new Date("2026-11-20T10:00:00Z"),
                orderedAt,
            });

            await orchestrator.upsertPurchase({
                purchase,
                purchaseItems: [] as never,
                merchantId: MERCHANT_ID,
                clientId,
            });

            expect(purchaseInteractionCreator.create).toHaveBeenCalledWith(
                expect.objectContaining({ orderedAt })
            );
        }
    );

    it("stores a renewal without claiming or attributing it", async () => {
        const {
            orchestrator,
            purchaseRepository,
            purchaseClaimRepository,
            purchaseInteractionCreator,
        } = makeOrchestrator();

        const result = await orchestrator.upsertPurchase({
            purchase,
            purchaseItems: [] as never,
            merchantId: MERCHANT_ID,
            clientId: "anon-1",
            skipAttribution: true,
        });

        expect(purchaseRepository.upsertWithItems).toHaveBeenCalledWith({
            purchase,
            items: [],
        });
        expect(
            purchaseClaimRepository.findByPurchaseKey
        ).not.toHaveBeenCalled();
        expect(purchaseInteractionCreator.create).not.toHaveBeenCalled();
        expect(result).toMatchObject({
            interactionLogId: null,
            identityGroupId: null,
        });
    });

    it("stores a redelivered subscription signal on the order, whatever its interaction did", async () => {
        const { orchestrator, purchaseRepository } = makeOrchestrator();
        const signalled = {
            ...purchase,
            subscription: {
                state: "pending" as const,
                attempts: 0,
                nextAttemptAt: null,
                candidate: "possible_renewal" as const,
            },
        };

        await orchestrator.upsertPurchase({
            purchase: signalled,
            purchaseItems: [] as never,
            merchantId: MERCHANT_ID,
            clientId: "anon-1",
            subscriptionSignal: "recurring_order_tag",
        });

        expect(purchaseRepository.upsertWithItems).toHaveBeenCalledWith(
            expect.objectContaining({ purchase: signalled })
        );
        expect(log.info).toHaveBeenCalledWith(
            {
                merchantId: MERCHANT_ID,
                orderId: "order-1",
                signal: "recurring_order_tag",
                candidate: "possible_renewal",
            },
            "Order delivered with a subscription signal"
        );
    });
});
