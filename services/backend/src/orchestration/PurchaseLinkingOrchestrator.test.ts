import { log } from "@backend-infrastructure";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IdentityNode } from "./identity";
import { PurchaseLinkingOrchestrator } from "./PurchaseLinkingOrchestrator";

vi.mock("@backend-infrastructure", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const CLAIMING_GROUP = "claiming-group";
const EXISTING_PURCHASE_GROUP = "existing-purchase-group";

const nodes: IdentityNode[] = [
    { type: "anonymous_fingerprint", value: "anon-1", merchantId: MERCHANT_ID },
];

function makeOrchestrator() {
    const purchaseRepository = {
        findByOrderAndToken: vi.fn(),
        updateIdentityGroup: vi.fn(),
        findItemsByPurchaseId: vi.fn().mockResolvedValue([]),
    };
    const purchaseClaimRepository = {
        upsert: vi
            .fn()
            .mockImplementation(
                (params: { claimingIdentityGroupId: string }) => ({
                    claimingIdentityGroupId: params.claimingIdentityGroupId,
                })
            ),
    };
    const identityOrchestrator = {
        resolveAndAssociate: vi.fn(),
        resolveForAttribution: vi.fn(),
        associate: vi.fn(),
    };
    const purchaseInteractionCreator = {
        create: vi.fn().mockResolvedValue("il-1"),
    };

    const orchestrator = new PurchaseLinkingOrchestrator(
        purchaseRepository as never,
        purchaseClaimRepository as never,
        identityOrchestrator as never,
        purchaseInteractionCreator as never
    );

    return {
        orchestrator,
        purchaseRepository,
        purchaseClaimRepository,
        identityOrchestrator,
        purchaseInteractionCreator,
    };
}

describe("PurchaseLinkingOrchestrator.claimPurchase", () => {
    let ctx: ReturnType<typeof makeOrchestrator>;

    beforeEach(() => {
        ctx = makeOrchestrator();
    });

    describe("§3.9 — /track/purchase, unauthenticated x-frak-client-id", () => {
        it("uses resolveForAttribution, never resolveAndAssociate, when no existing purchase row", async () => {
            ctx.identityOrchestrator.resolveForAttribution.mockResolvedValue({
                groupId: CLAIMING_GROUP,
            });
            ctx.purchaseRepository.findByOrderAndToken.mockResolvedValue(null);

            const result = await ctx.orchestrator.claimPurchase({
                identityNodes: nodes,
                merchantId: MERCHANT_ID,
                customerId: "cust-1",
                orderId: "order-1",
                token: "tok-1",
            });

            expect(result).toEqual({
                success: true,
                identityGroupId: CLAIMING_GROUP,
                pendingWebhook: true,
            });
            expect(
                ctx.identityOrchestrator.resolveForAttribution
            ).toHaveBeenCalledWith(nodes);
            expect(
                ctx.identityOrchestrator.resolveAndAssociate
            ).not.toHaveBeenCalled();
        });

        it("claims first-wins: never rebinds an existing claim to a later caller", async () => {
            ctx.identityOrchestrator.resolveForAttribution.mockResolvedValue({
                groupId: CLAIMING_GROUP,
            });
            ctx.purchaseRepository.findByOrderAndToken.mockResolvedValue(null);
            // A claim already exists for this (merchant, order, token), so the
            // repository keeps the original attribution and returns it.
            ctx.purchaseClaimRepository.upsert.mockResolvedValue({
                claimingIdentityGroupId: EXISTING_PURCHASE_GROUP,
            });

            const result = await ctx.orchestrator.claimPurchase({
                identityNodes: nodes,
                merchantId: MERCHANT_ID,
                customerId: "cust-1",
                orderId: "order-1",
                token: "tok-1",
            });

            // The claim row drives attribution once the webhook lands, so a
            // later unauthenticated caller must not be able to take it over.
            expect(ctx.purchaseClaimRepository.upsert).toHaveBeenCalledWith(
                expect.objectContaining({ rebindExisting: false })
            );
            expect(result.identityGroupId).toBe(EXISTING_PURCHASE_GROUP);
        });

        it("neither merges nor repoints an already-attributed purchase", async () => {
            ctx.identityOrchestrator.resolveForAttribution.mockResolvedValue({
                groupId: CLAIMING_GROUP,
            });
            ctx.purchaseRepository.findByOrderAndToken.mockResolvedValue({
                id: "purchase-1",
                identityGroupId: EXISTING_PURCHASE_GROUP,
                status: "pending",
                externalId: "ext-1",
                externalCustomerId: "cust-1",
                totalPrice: "10",
                currencyCode: "USD",
            });

            const result = await ctx.orchestrator.claimPurchase({
                identityNodes: nodes,
                merchantId: MERCHANT_ID,
                customerId: "cust-1",
                orderId: "order-1",
                token: "tok-1",
            });

            // The purchase keeps its stored attribution: merging is refused,
            // AND the row is not repointed at the claimer. Repointing would
            // let a forged `x-frak-client-id` steal an existing purchase —
            // the same class of hole as the merge itself.
            expect(result.identityGroupId).toBe(EXISTING_PURCHASE_GROUP);
            expect(ctx.identityOrchestrator.associate).not.toHaveBeenCalled();
            expect(
                ctx.purchaseRepository.updateIdentityGroup
            ).not.toHaveBeenCalled();
            expect(log.warn).toHaveBeenCalledWith(
                expect.objectContaining({
                    purchaseId: "purchase-1",
                    claimingGroupId: CLAIMING_GROUP,
                    purchaseGroupId: EXISTING_PURCHASE_GROUP,
                }),
                expect.stringContaining("keeping the stored group")
            );
        });
    });

    describe("late claim of a subscription checkout", () => {
        it("dates the checkout's interaction at its order, so it never sorts after a renewal backdated to a later order", async () => {
            const checkoutOrderedAt = new Date("2026-11-20T10:00:00Z");
            const renewalOrderedAt = new Date("2026-11-21T10:00:00Z");
            ctx.identityOrchestrator.resolveForAttribution.mockResolvedValue({
                groupId: CLAIMING_GROUP,
            });
            ctx.purchaseRepository.findByOrderAndToken.mockResolvedValue({
                id: "purchase-1",
                identityGroupId: null,
                status: "confirmed",
                externalId: "ext-1",
                externalCustomerId: "cust-1",
                totalPrice: "10",
                currencyCode: "EUR",
                createdAt: checkoutOrderedAt,
                subscription: {
                    state: "pending",
                    attempts: 0,
                    nextAttemptAt: null,
                },
            });
            ctx.purchaseRepository.updateIdentityGroup.mockResolvedValue(
                CLAIMING_GROUP
            );

            await ctx.orchestrator.claimPurchase({
                identityNodes: nodes,
                merchantId: MERCHANT_ID,
                customerId: "cust-1",
                orderId: "order-1",
                token: "tok-1",
            });

            const [params] =
                ctx.purchaseInteractionCreator.create.mock.calls[0] ?? [];
            expect(params.createdAt).toEqual(checkoutOrderedAt);
            expect(params.createdAt.getTime()).toBeLessThan(
                renewalOrderedAt.getTime()
            );
        });
    });
});
