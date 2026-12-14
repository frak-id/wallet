import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MerchantWebhook, PurchaseSelect } from "../domain/purchases";
import {
    type ResolvedSubscriptionOrder,
    type SubscriptionAnswer,
    SubscriptionAuthError,
    type SubscriptionLookupScope,
    type SubscriptionOrderRef,
    SubscriptionRateLimitError,
    SubscriptionUnavailableError,
} from "../domain/purchases/subscription/types";
import { SubscriptionResolutionOrchestrator } from "./SubscriptionResolutionOrchestrator";

const { emit, track, log } = vi.hoisted(() => ({
    emit: vi.fn(),
    track: vi.fn(),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("@backend-infrastructure", () => ({
    log,
    eventEmitter: { emit },
    productEvents: { track },
}));

const NOW = new Date("2026-11-26T12:00:00Z");
const MERCHANT = "merchant-1";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const createdAgo = (ms: number) => new Date(NOW.getTime() - ms);

const webhook: MerchantWebhook = {
    id: 1,
    merchantId: MERCHANT,
    hookSignatureKey: "key",
    createdAt: NOW,
    platform: "shopify",
    subscriptionProvider: "recharge",
    subscriptionCredentials: "blob",
};

const purchase = (over: Partial<PurchaseSelect> = {}): PurchaseSelect => ({
    id: "purchase-1",
    webhookId: 1,
    externalId: "order-1",
    externalCustomerId: "customer-1",
    purchaseToken: null,
    totalPrice: "30.00",
    currencyCode: "EUR",
    status: "confirmed",
    createdAt: new Date(NOW.getTime() - 60_000),
    updatedAt: NOW,
    identityGroupId: "group-buyer",
    subscription: { state: "pending", attempts: 0, nextAttemptAt: null },
    ...over,
});

const answer = (
    over: Partial<ResolvedSubscriptionOrder> = {}
): ResolvedSubscriptionOrder => ({
    kind: "checkout",
    providerSubscriptionIds: ["sub-1"],
    chargeIds: ["charge-1"],
    cyclesCovered: 1,
    merchandiseAmount: 27,
    ...over,
});

const UNKNOWN: SubscriptionAnswer = { outcome: "unknown" };

const answersFor = (
    orders: SubscriptionOrderRef[],
    reply: ResolvedSubscriptionOrder | SubscriptionAnswer
) =>
    new Map(
        orders.map((order) => [
            order.externalId,
            "outcome" in reply
                ? reply
                : ({ outcome: "resolved", order: reply } as const),
        ])
    );

type Setup = {
    due?: PurchaseSelect[];
    webhooks?: MerchantWebhook[];
    answer?: ResolvedSubscriptionOrder | SubscriptionAnswer | Error;
    connected?: boolean;
    interaction?: {
        id: string;
        processedAt?: Date | null;
        payload?: Record<string, unknown>;
    } | null;
    linked?: PurchaseSelect[];
    hasPlan?: boolean;
    dropped?: PurchaseSelect[];
    authError?: boolean;
    recovered?: boolean;
    unreadable?: boolean;
    loadError?: Error;
    chargeCounted?: boolean;
    staleWebhookIds?: number[];
    usable?: boolean;
};

function setup(options: Setup = {}) {
    const purchaseRepository = {
        findDueSubscriptionResolutions: vi
            .fn()
            .mockResolvedValue(options.due ?? [purchase()]),
        findWebhooksByIds: vi
            .fn()
            .mockResolvedValue(options.webhooks ?? [webhook]),
        updateSubscription: vi.fn().mockResolvedValue(undefined),
        deferDueSubscriptions: vi.fn().mockResolvedValue(undefined),
        updateIdentityGroup: vi
            .fn()
            .mockImplementation(async (_id: string, group: string) => group),
        hasCountedCharge: vi
            .fn()
            .mockResolvedValue(options.chargeCounted ?? false),
        findLinkedSubscriptionOrders: vi
            .fn()
            .mockResolvedValue(options.linked ?? []),
        findItemsByPurchaseId: vi.fn().mockResolvedValue([]),
        dropUnclaimedSubscriptions: vi
            .fn()
            .mockResolvedValue(options.dropped ?? []),
        findWebhookIdsWithUnclaimedSubscriptions: vi
            .fn()
            .mockResolvedValue(options.staleWebhookIds ?? []),
    };
    const assetLogRepository = {
        hasPlan: vi.fn().mockResolvedValue(options.hasPlan ?? true),
    };
    const resolveBatch = vi.fn(
        async (
            orders: SubscriptionOrderRef[],
            _token?: string,
            _scope?: SubscriptionLookupScope
        ): Promise<Map<string, SubscriptionAnswer>> => {
            const result = options.answer ?? answer();
            if (result instanceof Error) throw result;
            return answersFor(orders, result);
        }
    );
    const connectionService = {
        resolveProvider: vi.fn(async () => {
            if (options.loadError) throw options.loadError;
            if (options.unreadable) return "unreadable";
            return options.connected === false
                ? null
                : { resolver: { resolveBatch }, token: "token" };
        }),
        hasAuthError: vi.fn().mockReturnValue(options.authError ?? false),
        recheckAuthError: vi.fn().mockResolvedValue(options.recovered ?? false),
        recordAuthError: vi.fn().mockResolvedValue(undefined),
        isConnectionUsable: vi.fn().mockReturnValue(options.usable ?? true),
    };
    const interactionLogRepository = {
        findPurchaseByExternalId: vi
            .fn()
            .mockResolvedValue(options.interaction ?? null),
        setPurchaseSubscription: vi.fn().mockResolvedValue(true),
    };
    const creator = { create: vi.fn().mockResolvedValue("interaction-new") };
    const orchestrator = new SubscriptionResolutionOrchestrator(
        purchaseRepository as never,
        connectionService as never,
        interactionLogRepository as never,
        creator as never,
        assetLogRepository as never
    );
    return {
        orchestrator,
        assetLogRepository,
        purchaseRepository,
        connectionService,
        interactionLogRepository,
        creator,
        resolveBatch,
    };
}

const run = (s: ReturnType<typeof setup>) =>
    s.orchestrator.resolveDue({ limit: 10 });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    emit.mockClear();
    track.mockClear();
    for (const level of Object.values(log)) level.mockClear();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("SubscriptionResolutionOrchestrator: results", () => {
    it("hands a checkout to its waiting interaction", async () => {
        const s = setup({ interaction: { id: "interaction-1" } });

        await expect(run(s)).resolves.toEqual({
            resolved: 1,
            retry: 0,
            unresolved: 0,
            skipped: 0,
            throttled: 0,
            held: 0,
            dropped: 0,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "resolved",
                kind: "checkout",
                merchandiseAmount: 27,
            })
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            expect.objectContaining({
                state: "resolved",
                kind: "checkout",
                counted: true,
            }),
            expect.objectContaining({ close: false })
        );
        expect(emit).toHaveBeenCalledWith("newInteraction");
        expect(track).toHaveBeenCalledWith(
            "subscription_order_resolved",
            null,
            { kind: "checkout", provider: "recharge" }
        );
    });

    it("only records a checkout whose claim has not arrived", async () => {
        const s = setup({ interaction: null });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();
        expect(s.creator.create).not.toHaveBeenCalled();
    });

    it("turns the interaction a cart attribute created into a renewal", async () => {
        const s = setup({
            answer: answer({ kind: "renewal" }),
            interaction: { id: "interaction-1" },
        });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            expect.objectContaining({ kind: "renewal" }),
            expect.objectContaining({ close: false })
        );
        expect(s.creator.create).not.toHaveBeenCalled();
    });

    it("does not count a renewal the merchant earned nothing on", async () => {
        const s = setup({
            answer: answer({ kind: "renewal", merchandiseAmount: 0 }),
            interaction: { id: "interaction-1" },
        });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            expect.objectContaining({ counted: false }),
            expect.anything()
        );
    });

    it("closes the interaction of a prepaid shipment without a reward", async () => {
        const s = setup({
            answer: answer({
                kind: "prepaid_shipment",
                cyclesCovered: 0,
                merchandiseAmount: 0,
            }),
            interaction: { id: "interaction-1" },
        });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            expect.objectContaining({ counted: false, cyclesCovered: 0 }),
            expect.objectContaining({ close: true })
        );
        expect(emit).not.toHaveBeenCalled();
    });

    it("lets a plain order proceed as a plain purchase", async () => {
        const s = setup({
            answer: answer({ kind: "none", providerSubscriptionIds: [] }),
            interaction: { id: "interaction-1" },
        });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            null,
            expect.objectContaining({ close: false })
        );
        expect(emit).toHaveBeenCalledWith("newInteraction");
    });
});

describe("SubscriptionResolutionOrchestrator: an order handled as a purchase before its signal", () => {
    const orderedAt = new Date("2026-11-20T08:00:00Z");
    const paidAsPurchase = {
        id: "interaction-1",
        processedAt: NOW,
        payload: { orderId: "order-1" },
    };

    it("dates the interaction at its order and lets a subscription order reopen it", async () => {
        const s = setup({
            due: [purchase({ orderedAt })],
            interaction: { id: "interaction-1" },
        });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            expect.objectContaining({ kind: "checkout" }),
            { reopen: true, close: false, orderedAt }
        );
    });

    it("never reopens the interaction of an order the provider calls plain", async () => {
        const s = setup({
            answer: answer({ kind: "none", providerSubscriptionIds: [] }),
            interaction: paidAsPurchase,
        });
        s.interactionLogRepository.setPurchaseSubscription.mockResolvedValue(
            false
        );

        await expect(run(s)).resolves.toMatchObject({ resolved: 1 });

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            null,
            expect.objectContaining({ reopen: false })
        );
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "resolved", kind: "none" })
        );
    });

    it("keeps the purchase reward a checkout already earned and opens no plan", async () => {
        const s = setup({ interaction: paidAsPurchase });
        s.interactionLogRepository.setPurchaseSubscription.mockResolvedValue(
            false
        );

        await expect(run(s)).resolves.toMatchObject({
            resolved: 0,
            unresolved: 1,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledTimes(
            1
        );
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            {
                state: "unresolved",
                attempts: 0,
                nextAttemptAt: null,
                reason: "rewarded_as_purchase",
            }
        );
        expect(log.warn).toHaveBeenCalledWith(
            expect.objectContaining({
                orderId: "order-1",
                reason: "rewarded_as_purchase",
            }),
            "Subscription order given up"
        );
        expect(s.creator.create).not.toHaveBeenCalled();
    });

    it("reads an answer the interaction already carries as applied", async () => {
        const s = setup({
            interaction: {
                id: "interaction-1",
                processedAt: NOW,
                payload: {
                    orderId: "order-1",
                    subscription: { state: "resolved", kind: "checkout" },
                },
            },
        });
        s.interactionLogRepository.setPurchaseSubscription.mockResolvedValue(
            false
        );

        await expect(run(s)).resolves.toMatchObject({
            resolved: 1,
            unresolved: 0,
        });
    });
});

describe("SubscriptionResolutionOrchestrator: the reward job sets the interaction back to pending before the order is settled", () => {
    const PENDING = { state: "pending" };

    /** The reward job reads the order as still pending right before the resolver settles it. */
    const raced = (options: Setup) => {
        const s = setup({ interaction: { id: "interaction-1" }, ...options });
        const block: { current: unknown } = { current: PENDING };
        s.interactionLogRepository.setPurchaseSubscription.mockImplementation(
            async (_id: string, written: unknown) => {
                block.current = written;
                return true;
            }
        );
        s.purchaseRepository.updateSubscription.mockImplementation(async () => {
            block.current = PENDING;
        });
        return { s, block };
    };

    it("leaves a resolved checkout's interaction carrying the answer", async () => {
        const { s, block } = raced({});

        await expect(run(s)).resolves.toMatchObject({ resolved: 1 });

        expect(block.current).toMatchObject({
            state: "resolved",
            kind: "checkout",
        });
    });

    it("leaves a plain order's interaction with no block", async () => {
        const { s, block } = raced({
            answer: answer({ kind: "none", providerSubscriptionIds: [] }),
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 1 });

        expect(block.current).toBeNull();
    });

    it("leaves a given-up selling plan order's interaction with no block", async () => {
        const { s, block } = raced({
            answer: UNKNOWN,
            due: [
                purchase({
                    createdAt: createdAgo(25 * HOUR_MS),
                    subscription: {
                        state: "pending",
                        attempts: 10,
                        nextAttemptAt: null,
                        candidate: "selling_plan",
                    },
                }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(block.current).toBeNull();
    });
});

describe("SubscriptionResolutionOrchestrator: renewal subscriber", () => {
    const renewal = answer({ kind: "renewal" });
    const linked = (
        id: string,
        identityGroupId: string,
        providerSubscriptionIds: string[]
    ) =>
        purchase({
            id,
            identityGroupId,
            subscription: {
                state: "resolved",
                attempts: 1,
                nextAttemptAt: null,
                kind: "checkout",
                providerSubscriptionIds,
                cyclesCovered: 1,
                merchandiseAmount: 27,
            },
        });

    it("takes the identity of the order of the same provider subscription", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [
                linked("latest", "group-latest", ["sub-other"]),
                linked("first", "group-first", ["sub-1"]),
            ],
        });

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({
                identityGroupId: "group-first",
                merchantId: MERCHANT,
                cancelled: false,
                subscription: expect.objectContaining({ kind: "renewal" }),
            })
        );
        expect(s.purchaseRepository.updateIdentityGroup).toHaveBeenCalledWith(
            "purchase-1",
            "group-first",
            null
        );
    });

    it("falls back to the customer's latest linked subscription order", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [
                linked("latest", "group-latest", ["sub-other"]),
                linked("older", "group-older", ["sub-another"]),
            ],
        });

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ identityGroupId: "group-latest" })
        );
    });

    it("keeps the identity a purchase already carries", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: "group-own" })],
        });

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ identityGroupId: "group-own" })
        );
        expect(
            s.purchaseRepository.findLinkedSubscriptionOrders
        ).not.toHaveBeenCalled();
    });

    it("keeps a renewal whose owner is no longer linked pending instead of marking it resolved", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [
                {
                    ...linked("purchase-1", "group-first", ["sub-1"]),
                    id: "purchase-1",
                },
            ],
        });

        await expect(run(s)).resolves.toMatchObject({
            retry: 1,
            resolved: 0,
        });

        expect(s.creator.create).not.toHaveBeenCalled();
        expect(
            s.purchaseRepository.updateSubscription
        ).not.toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "resolved" })
        );
    });

    it("withholds an unattributed renewal the provider confirmed once it gives up", async () => {
        const s = setup({
            answer: renewal,
            due: [
                purchase({
                    identityGroupId: null,
                    createdAt: createdAgo(8 * DAY_MS),
                    subscription: {
                        state: "pending",
                        attempts: 3,
                        nextAttemptAt: null,
                        candidate: "selling_plan",
                    },
                }),
            ],
            linked: [linked("purchase-1", "group-first", ["sub-1"])],
        });
        s.interactionLogRepository.findPurchaseByExternalId
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(null)
            .mockResolvedValue({ id: "interaction-late" });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(s.creator.create).not.toHaveBeenCalled();
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "unresolved",
                candidate: "possible_renewal",
            })
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-late",
            null,
            expect.objectContaining({ close: true })
        );
        expect(emit).not.toHaveBeenCalled();
    });

    it("prefers the group that holds a plan over the latest or same-subscription order", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [
                linked("latest", "group-device-2", ["sub-1"]),
                linked("first", "group-holder", ["sub-other"]),
            ],
        });
        s.assetLogRepository.hasPlan.mockImplementation(
            async (_merchant: string, group: string) => group === "group-holder"
        );

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ identityGroupId: "group-holder" })
        );
    });

    it("among plan holders, prefers the one of the same provider subscription", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [
                linked("latest", "group-a", ["sub-other"]),
                linked("first", "group-b", ["sub-1"]),
            ],
        });

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ identityGroupId: "group-b" })
        );
    });

    it("records the interaction under the group that won a concurrent attribution", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [linked("first", "group-first", ["sub-1"])],
        });
        s.purchaseRepository.updateIdentityGroup.mockResolvedValue(
            "group-claimed"
        );

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ identityGroupId: "group-claimed" })
        );
    });

    it("hands the answer to an interaction a claim created first", async () => {
        const s = setup({
            answer: renewal,
            due: [purchase({ identityGroupId: null })],
            linked: [linked("first", "group-first", ["sub-1"])],
        });
        s.creator.create.mockResolvedValue(null);
        s.interactionLogRepository.findPurchaseByExternalId
            .mockResolvedValueOnce(null)
            .mockResolvedValue({ id: "interaction-claimed" });

        await run(s);

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-claimed",
            expect.objectContaining({ kind: "renewal" }),
            expect.objectContaining({ close: false })
        );
    });

    it("creates the interaction of a refunded renewal already cancelled", async () => {
        const s = setup({
            answer: renewal,
            due: [
                purchase({ identityGroupId: "group-own", status: "refunded" }),
            ],
        });

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ cancelled: true })
        );
    });
});

describe("SubscriptionResolutionOrchestrator: who is worth asking", () => {
    const linkedCheckout = purchase({
        id: "checkout",
        identityGroupId: "group-first",
        subscription: {
            state: "resolved",
            attempts: 1,
            nextAttemptAt: null,
            kind: "checkout",
            providerSubscriptionIds: ["sub-1"],
            cyclesCovered: 1,
            merchandiseAmount: 27,
        },
    });

    it("asks the provider about the order of a subscriber holding a plan", async () => {
        const s = setup({
            answer: answer({ kind: "renewal" }),
            due: [purchase({ identityGroupId: null })],
            linked: [linkedCheckout],
            hasPlan: true,
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 1 });

        expect(s.assetLogRepository.hasPlan).toHaveBeenCalledWith(
            MERCHANT,
            "group-first"
        );
        expect(s.resolveBatch).toHaveBeenCalled();
    });

    it("skips an unlinked order of a subscriber without a plan, without asking the provider", async () => {
        const s = setup({
            due: [purchase({ identityGroupId: null })],
            linked: [linkedCheckout],
            hasPlan: false,
        });

        await expect(run(s)).resolves.toMatchObject({
            skipped: 1,
            resolved: 0,
        });

        expect(s.resolveBatch).not.toHaveBeenCalled();
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "pending", attempts: 1 })
        );
    });

    it("keeps an unlinked order a day old, without asking the provider", async () => {
        const s = setup({
            due: [
                purchase({
                    identityGroupId: null,
                    createdAt: createdAgo(25 * HOUR_MS),
                }),
            ],
            linked: [linkedCheckout],
            hasPlan: false,
        });

        await expect(run(s)).resolves.toMatchObject({
            skipped: 1,
            unresolved: 0,
        });

        expect(s.resolveBatch).not.toHaveBeenCalled();
    });

    it("gives up on an unlinked order after 7 days without asking the provider", async () => {
        const s = setup({
            due: [
                purchase({
                    identityGroupId: null,
                    createdAt: createdAgo(7 * DAY_MS + HOUR_MS),
                }),
            ],
            linked: [linkedCheckout],
            hasPlan: false,
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(s.resolveBatch).not.toHaveBeenCalled();
    });

    it("asks a linked order without checking for a plan", async () => {
        const s = setup({ interaction: { id: "interaction-1" } });

        await run(s);

        expect(s.assetLogRepository.hasPlan).not.toHaveBeenCalled();
        expect(s.resolveBatch).toHaveBeenCalled();
    });

    it("drops the orders nobody can earn on before resolving the rest", async () => {
        const s = setup({
            due: [],
            dropped: Array.from({ length: 4 }, (_, i) =>
                purchase({ id: `dropped-${i}` })
            ),
        });

        await expect(run(s)).resolves.toMatchObject({ dropped: 4 });

        expect(
            s.purchaseRepository.dropUnclaimedSubscriptions
        ).toHaveBeenCalledWith(new Date(NOW.getTime() - DAY_MS), {
            except: [],
        });
    });

    it("keeps the unclaimed orders of a merchant whose connection is down for 7 days", async () => {
        const s = setup({
            due: [],
            staleWebhookIds: [1],
            usable: false,
        });

        await run(s);

        expect(
            s.purchaseRepository.dropUnclaimedSubscriptions
        ).toHaveBeenCalledWith(new Date(NOW.getTime() - DAY_MS), {
            except: [1],
        });
        expect(
            s.purchaseRepository.dropUnclaimedSubscriptions
        ).toHaveBeenCalledWith(new Date(NOW.getTime() - 7 * DAY_MS), {
            only: [1],
        });
    });

    it("drops the unclaimed orders of a healthy merchant after a day", async () => {
        const s = setup({ due: [], staleWebhookIds: [1], usable: true });

        await run(s);

        expect(
            s.purchaseRepository.dropUnclaimedSubscriptions
        ).toHaveBeenCalledWith(new Date(NOW.getTime() - DAY_MS), {
            except: [],
        });
        expect(
            s.purchaseRepository.dropUnclaimedSubscriptions
        ).toHaveBeenCalledTimes(1);
    });
});

describe("SubscriptionResolutionOrchestrator: rate limits", () => {
    it("leaves a throttled merchant's other orders for the next run", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(2000),
            due: [
                purchase({ id: "purchase-1" }),
                purchase({ id: "purchase-2", externalId: "order-2" }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({
            throttled: 2,
            retry: 0,
        });

        expect(s.resolveBatch).toHaveBeenCalledTimes(1);
    });

    it("counts another order the throttle gave up on as given up, not as throttled", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(2000),
            due: [
                purchase({ id: "purchase-1" }),
                purchase({
                    id: "purchase-2",
                    externalId: "order-2",
                    createdAt: createdAgo(8 * DAY_MS),
                }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({
            throttled: 1,
            unresolved: 1,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-2",
            expect.objectContaining({
                state: "unresolved",
                reason: "provider_throttled",
            })
        );
    });

    it("pushes every due order of a throttled merchant past Retry-After without counting an attempt", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(300_000),
            due: [
                purchase({ id: "purchase-1" }),
                purchase({ id: "purchase-2", externalId: "order-2" }),
            ],
        });
        const nextAttemptAt = new Date(NOW.getTime() + 300_000).toISOString();

        await run(s);

        for (const id of ["purchase-1", "purchase-2"]) {
            expect(
                s.purchaseRepository.updateSubscription
            ).toHaveBeenCalledWith(
                id,
                expect.objectContaining({
                    state: "pending",
                    attempts: 0,
                    nextAttemptAt,
                })
            );
        }
    });

    it("does not retry before a Retry-After of hours", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(10 * HOUR_MS),
        });

        await run(s);

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                nextAttemptAt: new Date(
                    NOW.getTime() + 10 * HOUR_MS
                ).toISOString(),
            })
        );
    });

    it("counts Retry-After from when the provider answered, not from the run start", async () => {
        const s = setup({ answer: new SubscriptionRateLimitError(300_000) });
        s.resolveBatch.mockImplementationOnce(async () => {
            vi.setSystemTime(new Date(NOW.getTime() + 30_000));
            throw new SubscriptionRateLimitError(300_000);
        });

        await run(s);

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                nextAttemptAt: new Date(NOW.getTime() + 330_000).toISOString(),
            })
        );
    });

    it("waits at least the base backoff when Retry-After is shorter", async () => {
        const s = setup({ answer: new SubscriptionRateLimitError(2000) });

        await run(s);

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                nextAttemptAt: new Date(NOW.getTime() + 60_000).toISOString(),
            })
        );
    });

    it("asks for at most half a batch per webhook, so one backlog cannot hide the others", async () => {
        const s = setup({ due: [] });

        await s.orchestrator.resolveDue({ limit: 4 });

        expect(
            s.purchaseRepository.findDueSubscriptionResolutions
        ).toHaveBeenCalledWith(NOW, 4, 2, { above: 50, perWebhook: 10 });
    });

    it("keeps resolving the orders of other merchants", async () => {
        const other: MerchantWebhook = { ...webhook, id: 2, merchantId: "m-2" };
        const s = setup({
            due: [
                purchase({ id: "purchase-1" }),
                purchase({ id: "purchase-2", webhookId: 2 }),
            ],
            webhooks: [webhook, other],
        });
        s.resolveBatch.mockRejectedValueOnce(
            new SubscriptionRateLimitError(2000)
        );

        await expect(run(s)).resolves.toMatchObject({
            throttled: 1,
            resolved: 1,
        });
    });
});

describe("SubscriptionResolutionOrchestrator: failing providers", () => {
    const twoOrders = [
        purchase({ id: "purchase-1" }),
        purchase({ id: "purchase-2", externalId: "order-2" }),
    ];

    it("stops asking about a merchant's orders after its token is rejected", async () => {
        const s = setup({
            answer: new SubscriptionAuthError(),
            due: twoOrders,
        });

        await expect(run(s)).resolves.toMatchObject({ retry: 1, skipped: 1 });

        expect(s.resolveBatch).toHaveBeenCalledTimes(1);
        expect(s.connectionService.recordAuthError).toHaveBeenCalledTimes(1);
        expect(s.purchaseRepository.deferDueSubscriptions).toHaveBeenCalledWith(
            1,
            {
                now: NOW,
                until: new Date(NOW.getTime() + 15 * 60_000),
                createdAfter: new Date(NOW.getTime() - 7 * DAY_MS),
            }
        );
        expect(
            s.purchaseRepository.updateSubscription
        ).not.toHaveBeenCalledWith("purchase-2", expect.anything());
    });

    it("does not call a merchant whose stored token was already rejected", async () => {
        const s = setup({ authError: true, due: twoOrders });

        await expect(run(s)).resolves.toMatchObject({ retry: 1, skipped: 1 });

        expect(s.connectionService.resolveProvider).not.toHaveBeenCalled();
        expect(s.resolveBatch).not.toHaveBeenCalled();
    });

    it("keeps the orders of a merchant with a rejected token past a day, rechecking every 15 minutes", async () => {
        const s = setup({
            authError: true,
            due: [purchase({ createdAt: createdAgo(6 * DAY_MS) })],
        });

        await expect(run(s)).resolves.toMatchObject({
            retry: 1,
            unresolved: 0,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "pending",
                attempts: 0,
                nextAttemptAt: new Date(
                    NOW.getTime() + 15 * 60_000
                ).toISOString(),
            })
        );
    });

    it("lets the orders of a merchant with a rejected token age out after 7 days", async () => {
        const s = setup({
            authError: true,
            due: [purchase({ createdAt: createdAgo(7 * DAY_MS + HOUR_MS) })],
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });
    });

    it("keeps the orders of a merchant whose rejection lands mid-run past a day", async () => {
        const s = setup({
            answer: new SubscriptionAuthError(),
            due: [purchase({ createdAt: createdAgo(3 * DAY_MS) })],
        });

        await expect(run(s)).resolves.toMatchObject({
            retry: 1,
            unresolved: 0,
        });
    });

    it("stops asking about a merchant's orders after the provider is unreachable", async () => {
        const s = setup({
            answer: new SubscriptionUnavailableError(),
            due: twoOrders,
        });

        await expect(run(s)).resolves.toMatchObject({ retry: 1, skipped: 1 });

        expect(s.resolveBatch).toHaveBeenCalledTimes(1);
    });

    it("pushes a down merchant's due orders back with one write instead of one per order", async () => {
        const orders = Array.from({ length: 20 }, (_, index) =>
            purchase({ id: `purchase-${index}`, externalId: `order-${index}` })
        );
        const s = setup({ answer: new SubscriptionAuthError(), due: orders });

        await expect(run(s)).resolves.toMatchObject({ retry: 1, skipped: 19 });

        expect(
            s.purchaseRepository.deferDueSubscriptions
        ).toHaveBeenCalledOnce();
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledOnce();
    });

    it("pushes a disconnected merchant's due orders back 15 minutes with one write", async () => {
        const s = setup({ connected: false, due: twoOrders });

        await expect(run(s)).resolves.toMatchObject({ retry: 1, skipped: 1 });

        expect(s.purchaseRepository.deferDueSubscriptions).toHaveBeenCalledWith(
            1,
            expect.objectContaining({
                until: new Date(NOW.getTime() + 15 * 60_000),
            })
        );
    });

    it("pushes a rejected-token merchant's due orders back 15 minutes, as soon as the stored error is read", async () => {
        const s = setup({ authError: true, due: twoOrders });

        await run(s);

        expect(s.purchaseRepository.deferDueSubscriptions).toHaveBeenCalledWith(
            1,
            expect.objectContaining({
                until: new Date(NOW.getTime() + 15 * 60_000),
            })
        );
    });

    it("retries a provider outage after one minute, not 15", async () => {
        const s = setup({
            answer: new SubscriptionUnavailableError(),
            due: twoOrders,
        });

        await run(s);

        expect(s.purchaseRepository.deferDueSubscriptions).toHaveBeenCalledWith(
            1,
            expect.objectContaining({
                until: new Date(NOW.getTime() + 60_000),
            })
        );
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "pending",
                attempts: 0,
                nextAttemptAt: new Date(NOW.getTime() + 60_000).toISOString(),
            })
        );
    });

    it("retries a failed connection check after one minute, not 15", async () => {
        const s = setup({ loadError: new Error("kms down"), due: twoOrders });

        await run(s);

        expect(s.purchaseRepository.deferDueSubscriptions).toHaveBeenCalledWith(
            1,
            expect.objectContaining({
                until: new Date(NOW.getTime() + 60_000),
            })
        );
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                nextAttemptAt: new Date(NOW.getTime() + 60_000).toISOString(),
            })
        );
    });

    it("gives up the orders of a blocked merchant that are older than 7 days", async () => {
        const s = setup({
            answer: new SubscriptionAuthError(),
            due: [
                purchase({ id: "young" }),
                purchase({
                    id: "old",
                    externalId: "order-old",
                    createdAt: createdAgo(7 * DAY_MS + HOUR_MS),
                }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({
            retry: 1,
            unresolved: 1,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "old",
            expect.objectContaining({ state: "unresolved" })
        );
    });

    it("leaves the rest of the batch for the next run once the time budget is spent", async () => {
        const s = setup({ due: twoOrders });
        s.resolveBatch.mockImplementationOnce(async (orders) => {
            vi.setSystemTime(new Date(NOW.getTime() + 45_000));
            return answersFor(orders, answer());
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 1 });

        expect(s.resolveBatch).toHaveBeenCalledTimes(1);
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledOnce();
    });
});

describe("SubscriptionResolutionOrchestrator: unexpected failures", () => {
    it("backs a failing order off instead of leaving it at the head of the queue", async () => {
        const s = setup({ interaction: { id: "interaction-1" } });
        s.interactionLogRepository.setPurchaseSubscription.mockRejectedValue(
            new Error("db down")
        );

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "pending", attempts: 1 })
        );
    });

    it("keeps a failing order past a day", async () => {
        const s = setup({
            interaction: { id: "interaction-1" },
            due: [purchase({ createdAt: createdAgo(25 * HOUR_MS) })],
        });
        s.interactionLogRepository.setPurchaseSubscription.mockRejectedValueOnce(
            new Error("db down")
        );

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });
    });

    it("gives up on a failing order once it is 7 days old", async () => {
        const s = setup({
            interaction: { id: "interaction-1" },
            due: [purchase({ createdAt: createdAgo(7 * DAY_MS + HOUR_MS) })],
        });
        s.interactionLogRepository.setPurchaseSubscription.mockRejectedValueOnce(
            new Error("db down")
        );

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });
    });

    it("marks an order unresolved when its webhook is unknown and the first write fails", async () => {
        const s = setup({ webhooks: [] });
        s.purchaseRepository.updateSubscription.mockRejectedValueOnce(
            new Error("db down")
        );

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(
            s.purchaseRepository.updateSubscription
        ).toHaveBeenLastCalledWith("purchase-1", {
            state: "unresolved",
            attempts: 0,
            nextAttemptAt: null,
            reason: "missing_webhook",
        });
    });

    it("keeps an order pending when the interaction write fails, so the reward is not lost", async () => {
        const s = setup({ answer: answer({ kind: "renewal" }) });
        s.interactionLogRepository.findPurchaseByExternalId.mockRejectedValue(
            new Error("db down")
        );

        await run(s);

        expect(
            s.purchaseRepository.updateSubscription
        ).not.toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "resolved" })
        );
    });

    it("writes the interaction before marking the order resolved", async () => {
        const s = setup({ interaction: { id: "interaction-1" } });

        await run(s);

        const interactionWrite =
            s.interactionLogRepository.setPurchaseSubscription.mock
                .invocationCallOrder[0] ?? 0;
        const orderWrite =
            s.purchaseRepository.updateSubscription.mock
                .invocationCallOrder[0] ?? 0;
        expect(interactionWrite).toBeLessThan(orderWrite);
    });

    it("keeps an order without a creation date for the full give-up window", async () => {
        const s = setup({
            answer: UNKNOWN,
            due: [purchase({ createdAt: null })],
        });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });
    });
});

describe("SubscriptionResolutionOrchestrator: lookups shared by a run", () => {
    it("reuses a customer's plan and the token across a run, and reloads the linked orders once one resolved", async () => {
        const s = setup({
            due: [
                purchase({ id: "purchase-1", identityGroupId: null }),
                purchase({
                    id: "purchase-2",
                    externalId: "order-2",
                    identityGroupId: null,
                }),
            ],
            answer: answer({ kind: "renewal" }),
            linked: [
                purchase({
                    id: "checkout",
                    identityGroupId: "group-first",
                }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 2 });

        expect(
            s.purchaseRepository.findLinkedSubscriptionOrders
        ).toHaveBeenCalledTimes(2);
        expect(s.assetLogRepository.hasPlan).toHaveBeenCalledOnce();
        expect(s.connectionService.resolveProvider).toHaveBeenCalledOnce();
    });
});

describe("SubscriptionResolutionOrchestrator: batched lookups", () => {
    const other: MerchantWebhook = { ...webhook, id: 2, merchantId: "m-2" };

    it("asks the provider once per webhook, about every due order of it", async () => {
        const s = setup({
            due: [
                purchase({ id: "purchase-1", externalId: "order-1" }),
                purchase({ id: "purchase-2", externalId: "order-2" }),
                purchase({
                    id: "purchase-3",
                    externalId: "order-3",
                    webhookId: 2,
                }),
            ],
            webhooks: [webhook, other],
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 3 });

        expect(s.resolveBatch).toHaveBeenCalledTimes(2);
        expect(
            s.resolveBatch.mock.calls.map(([orders]) =>
                orders.map((order) => order.externalId)
            )
        ).toEqual([["order-1", "order-2"], ["order-3"]]);
    });

    it("bounds the lookups by the run's deadline", async () => {
        const s = setup();

        await run(s);

        expect(s.resolveBatch.mock.calls[0]?.[2]?.signal).toBeInstanceOf(
            AbortSignal
        );
    });

    it("applies no answer from a lookup cut short, and retries the whole webhook", async () => {
        const s = setup({
            answer: new SubscriptionUnavailableError(),
            due: [
                purchase({ id: "purchase-1", externalId: "order-1" }),
                purchase({ id: "purchase-2", externalId: "order-2" }),
            ],
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({
            resolved: 0,
            retry: 1,
            skipped: 1,
        });

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();
        expect(
            s.purchaseRepository.updateSubscription
        ).not.toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ state: "resolved" })
        );
        expect(s.purchaseRepository.deferDueSubscriptions).toHaveBeenCalledWith(
            1,
            expect.objectContaining({
                until: new Date(NOW.getTime() + 60_000),
            })
        );
    });

    it("backs off an order the provider answered incompletely, without touching its interaction", async () => {
        const s = setup({
            answer: { outcome: "incomplete" },
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "pending",
                attempts: 1,
                nextAttemptAt: new Date(NOW.getTime() + 60_000).toISOString(),
            })
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();
    });

    it("keeps an incompletely answered order past a day, until 7 days", async () => {
        const young = setup({
            answer: { outcome: "incomplete" },
            due: [purchase({ createdAt: createdAgo(2 * DAY_MS) })],
        });
        await expect(run(young)).resolves.toMatchObject({
            retry: 1,
            unresolved: 0,
        });

        const old = setup({
            answer: { outcome: "incomplete" },
            due: [purchase({ createdAt: createdAgo(7 * DAY_MS + HOUR_MS) })],
        });
        await expect(run(old)).resolves.toMatchObject({ unresolved: 1 });
    });
});

describe("SubscriptionResolutionOrchestrator: currency mismatch", () => {
    const mismatch: SubscriptionAnswer = {
        outcome: "currency_mismatch",
        providerCurrency: "USD",
        orderCurrency: "EUR",
    };

    it("holds the order pending with its reason and both currencies, leaving its interaction pending", async () => {
        const s = setup({
            answer: mismatch,
            interaction: { id: "interaction-1" },
            due: [
                purchase({
                    subscription: {
                        state: "pending",
                        attempts: 2,
                        nextAttemptAt: null,
                        candidate: "possible_renewal",
                    },
                }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({
            held: 1,
            resolved: 0,
            retry: 0,
            unresolved: 0,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            {
                state: "pending",
                attempts: 2,
                nextAttemptAt: null,
                candidate: "possible_renewal",
                reason: "currency_mismatch",
                currencies: { provider: "USD", order: "EUR" },
            }
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();
        expect(s.creator.create).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it("logs the held order once, with both currencies", async () => {
        const s = setup({ answer: mismatch });

        await run(s);

        expect(log.warn).toHaveBeenCalledWith(
            {
                merchantId: MERCHANT,
                webhookId: 1,
                purchaseId: "purchase-1",
                orderId: "order-1",
                providerCurrency: "USD",
                orderCurrency: "EUR",
            },
            "Subscription order held on a currency mismatch"
        );
    });

    it.each([
        ["past the day an unknown order is given up after", 25 * HOUR_MS],
        ["past the 7 days of an outage", 8 * DAY_MS],
    ])("does not give up a held order %s", async (_case, age) => {
        const s = setup({
            answer: mismatch,
            interaction: { id: "interaction-1" },
            due: [purchase({ createdAt: createdAgo(age) })],
        });

        await expect(run(s)).resolves.toMatchObject({
            held: 1,
            unresolved: 0,
        });

        expect(
            s.purchaseRepository.updateSubscription
        ).not.toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "unresolved" })
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();
    });
});

describe("SubscriptionResolutionOrchestrator: visibility", () => {
    const old = createdAgo(8 * DAY_MS);
    const linkedCheckout = purchase({
        id: "checkout",
        identityGroupId: "group-first",
        subscription: {
            state: "resolved",
            attempts: 1,
            nextAttemptAt: null,
            kind: "checkout",
            providerSubscriptionIds: ["sub-1"],
        },
    });

    it.each<[string, Setup]>([
        ["provider_unknown", { answer: UNKNOWN }],
        ["provider_incomplete", { answer: { outcome: "incomplete" } }],
        [
            "provider_unavailable",
            { answer: new SubscriptionUnavailableError() },
        ],
        [
            "provider_throttled",
            { answer: new SubscriptionRateLimitError(2000) },
        ],
        ["provider_auth", { answer: new SubscriptionAuthError() }],
        ["provider_disconnected", { connected: false }],
        ["resolution_error", { answer: new Error("boom") }],
        [
            "unclaimed",
            {
                due: [purchase({ identityGroupId: null, createdAt: old })],
                linked: [linkedCheckout],
                hasPlan: false,
            },
        ],
        [
            "unattributed",
            {
                answer: answer({ kind: "renewal" }),
                due: [purchase({ identityGroupId: null, createdAt: old })],
                linked: [{ ...linkedCheckout, id: "purchase-1" }],
            },
        ],
        ["missing_webhook", { webhooks: [] }],
    ])(
        "stores and logs %s when it gives an order up",
        async (reason, options) => {
            const s = setup({
                due: [
                    purchase({
                        createdAt: old,
                        subscription: {
                            state: "pending",
                            attempts: 3,
                            nextAttemptAt: null,
                            candidate: "possible_renewal",
                        },
                    }),
                ],
                ...options,
            });

            await run(s);

            expect(
                s.purchaseRepository.updateSubscription
            ).toHaveBeenCalledWith(
                "purchase-1",
                expect.objectContaining({ state: "unresolved", reason })
            );
            expect(log.warn).toHaveBeenCalledWith(
                expect.objectContaining({
                    webhookId: 1,
                    purchaseId: "purchase-1",
                    orderId: "order-1",
                    reason,
                    ageMs: 8 * DAY_MS,
                }),
                "Subscription order given up"
            );
        }
    );

    it("logs every field of a give-up", async () => {
        const s = setup({
            answer: UNKNOWN,
            due: [
                purchase({
                    createdAt: createdAgo(25 * HOUR_MS),
                    subscription: {
                        state: "pending",
                        attempts: 9,
                        nextAttemptAt: null,
                        candidate: "selling_plan",
                    },
                }),
            ],
        });

        await run(s);

        expect(log.warn).toHaveBeenCalledWith(
            {
                merchantId: MERCHANT,
                webhookId: 1,
                purchaseId: "purchase-1",
                orderId: "order-1",
                candidate: "selling_plan",
                reason: "provider_unknown",
                attempts: 10,
                ageMs: 25 * HOUR_MS,
            },
            "Subscription order given up"
        );
    });

    it("logs each unclaimed order it drops, with its merchant", async () => {
        const s = setup({
            due: [],
            staleWebhookIds: [1],
            dropped: [
                purchase({
                    id: "dropped-1",
                    externalId: "order-dropped",
                    createdAt: createdAgo(2 * DAY_MS),
                }),
            ],
        });

        await run(s);

        expect(log.warn).toHaveBeenCalledWith(
            expect.objectContaining({
                merchantId: MERCHANT,
                purchaseId: "dropped-1",
                orderId: "order-dropped",
                reason: "unclaimed",
                ageMs: 2 * DAY_MS,
            }),
            "Subscription order given up"
        );
    });

    it("closes each run with one summary log", async () => {
        const s = setup({
            due: [
                purchase({ id: "purchase-1", externalId: "order-1" }),
                purchase({ id: "purchase-2", externalId: "order-2" }),
                purchase({
                    id: "purchase-3",
                    externalId: "order-3",
                    createdAt: old,
                }),
            ],
            dropped: [purchase({ id: "dropped-1" })],
        });
        s.resolveBatch.mockImplementationOnce(
            async (_orders, _token, scope) => {
                if (scope) scope.requests += 2;
                vi.setSystemTime(new Date(NOW.getTime() + 1_500));
                return new Map<string, SubscriptionAnswer>([
                    ["order-1", { outcome: "resolved", order: answer() }],
                    [
                        "order-2",
                        {
                            outcome: "resolved",
                            order: answer({
                                kind: "none",
                                providerSubscriptionIds: [],
                            }),
                        },
                    ],
                    ["order-3", UNKNOWN],
                ]);
            }
        );

        await run(s);

        expect(log.info).toHaveBeenCalledOnce();
        expect(log.info).toHaveBeenCalledWith(
            {
                selected: 3,
                resolved: 2,
                retry: 0,
                unresolved: 1,
                skipped: 0,
                throttled: 0,
                held: 0,
                dropped: 1,
                resolvedByKind: { checkout: 1, none: 1 },
                givenUpByReason: { unclaimed: 1, provider_unknown: 1 },
                providerCalls: 2,
                elapsedMs: 1_500,
                budgetExhausted: false,
            },
            "Subscription resolution run completed"
        );
    });

    it("says when the time budget cut a run short", async () => {
        const s = setup({
            due: [
                purchase({ id: "purchase-1", externalId: "order-1" }),
                purchase({ id: "purchase-2", externalId: "order-2" }),
            ],
        });
        s.resolveBatch.mockImplementationOnce(async (orders) => {
            vi.setSystemTime(new Date(NOW.getTime() + 45_000));
            return answersFor(orders, answer());
        });

        await run(s);

        expect(log.info).toHaveBeenCalledWith(
            expect.objectContaining({ selected: 2, budgetExhausted: true }),
            "Subscription resolution run completed"
        );
    });

    it("logs an idle run too", async () => {
        const s = setup({ due: [] });

        await run(s);

        expect(log.info).toHaveBeenCalledWith(
            expect.objectContaining({
                selected: 0,
                providerCalls: 0,
                budgetExhausted: false,
            }),
            "Subscription resolution run completed"
        );
    });
});

describe("SubscriptionResolutionOrchestrator: retries", () => {
    it("retries after one minute, then backs off", async () => {
        const first = setup({ answer: UNKNOWN });
        await run(first);
        expect(
            first.purchaseRepository.updateSubscription
        ).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "pending",
                attempts: 1,
                nextAttemptAt: new Date(NOW.getTime() + 60_000).toISOString(),
            })
        );

        const third = setup({
            answer: UNKNOWN,
            due: [
                purchase({
                    subscription: {
                        state: "pending",
                        attempts: 2,
                        nextAttemptAt: null,
                    },
                }),
            ],
        });
        await run(third);
        expect(
            third.purchaseRepository.updateSubscription
        ).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                attempts: 3,
                nextAttemptAt: new Date(NOW.getTime() + 240_000).toISOString(),
            })
        );
    });

    it("never waits more than two hours", async () => {
        const s = setup({
            answer: UNKNOWN,
            due: [
                purchase({
                    subscription: {
                        state: "pending",
                        attempts: 20,
                        nextAttemptAt: null,
                    },
                }),
            ],
        });

        await run(s);

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                nextAttemptAt: new Date(
                    NOW.getTime() + 2 * 3_600_000
                ).toISOString(),
            })
        );
    });

    it("gives up on a selling-plan order after 24 hours and lets it proceed as a purchase", async () => {
        const s = setup({
            answer: UNKNOWN,
            due: [
                purchase({
                    createdAt: new Date(NOW.getTime() - 25 * 3_600_000),
                    subscription: {
                        state: "pending",
                        attempts: 9,
                        nextAttemptAt: null,
                        candidate: "selling_plan",
                    },
                }),
            ],
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            {
                state: "unresolved",
                attempts: 10,
                nextAttemptAt: null,
                candidate: "selling_plan",
                reason: "provider_unknown",
            }
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            null,
            expect.objectContaining({ close: false })
        );
    });

    it("gives up on a possible renewal after 24 hours by closing its interaction without a reward", async () => {
        const s = setup({
            answer: UNKNOWN,
            due: [
                purchase({
                    createdAt: new Date(NOW.getTime() - 25 * 3_600_000),
                    subscription: {
                        state: "pending",
                        attempts: 9,
                        nextAttemptAt: null,
                        candidate: "possible_renewal",
                    },
                }),
            ],
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            null,
            expect.objectContaining({ close: true })
        );
        expect(emit).not.toHaveBeenCalled();
    });

    it("keeps the order of a merchant that disconnected pending, rechecking every 15 minutes", async () => {
        const s = setup({
            connected: false,
            due: [
                purchase({
                    createdAt: createdAgo(3 * DAY_MS),
                    subscription: {
                        state: "pending",
                        attempts: 0,
                        nextAttemptAt: null,
                        candidate: "possible_renewal",
                    },
                }),
            ],
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.resolveBatch).not.toHaveBeenCalled();
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();
        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "pending",
                attempts: 0,
                nextAttemptAt: new Date(
                    NOW.getTime() + 15 * 60_000
                ).toISOString(),
            })
        );
    });

    it("closes the interaction of a possible renewal once the merchant stayed disconnected for 7 days", async () => {
        const s = setup({
            connected: false,
            due: [
                purchase({
                    createdAt: createdAgo(7 * DAY_MS + HOUR_MS),
                    subscription: {
                        state: "pending",
                        attempts: 0,
                        nextAttemptAt: null,
                        candidate: "possible_renewal",
                    },
                }),
            ],
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });

        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            null,
            expect.objectContaining({ close: true })
        );
    });

    it("lets a selling-plan order wait past a day while the merchant is disconnected, then proceed as a purchase", async () => {
        const planOrder = (ageMs: number) =>
            purchase({
                createdAt: createdAgo(ageMs),
                subscription: {
                    state: "pending",
                    attempts: 0,
                    nextAttemptAt: null,
                    candidate: "selling_plan",
                },
            });
        const waiting = setup({
            connected: false,
            due: [planOrder(5 * DAY_MS)],
            interaction: { id: "interaction-1" },
        });
        await expect(run(waiting)).resolves.toMatchObject({ retry: 1 });
        expect(
            waiting.interactionLogRepository.setPurchaseSubscription
        ).not.toHaveBeenCalled();

        const expired = setup({
            connected: false,
            due: [planOrder(7 * DAY_MS + HOUR_MS)],
            interaction: { id: "interaction-1" },
        });
        await expect(run(expired)).resolves.toMatchObject({ unresolved: 1 });
        expect(
            expired.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-1",
            null,
            expect.objectContaining({ close: false })
        );
    });

    it("records a credential integrity failure on the merchant and retries", async () => {
        const s = setup({ unreadable: true });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.connectionService.recordAuthError).toHaveBeenCalledWith(
            webhook
        );
        expect(s.resolveBatch).not.toHaveBeenCalled();
    });

    it("retries without recording an error when the credentials cannot be loaded", async () => {
        const s = setup({ loadError: new Error("kms down") });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.connectionService.recordAuthError).not.toHaveBeenCalled();
        expect(s.resolveBatch).not.toHaveBeenCalled();
    });

    it("lets the resolver ask whether another order already counted a charge", async () => {
        const s = setup({ chargeCounted: true });
        s.resolveBatch.mockImplementationOnce(async (orders) => {
            await orders[0]?.isChargeCounted("charge-9");
            return answersFor(orders, answer());
        });

        await run(s);

        expect(s.purchaseRepository.hasCountedCharge).toHaveBeenCalledWith({
            webhookId: 1,
            chargeId: "charge-9",
            excludePurchaseId: "purchase-1",
        });
    });

    it("keeps the rejected token on the merchant and retries", async () => {
        const s = setup({ answer: new SubscriptionAuthError() });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.connectionService.recordAuthError).toHaveBeenCalledWith(
            webhook
        );
    });

    it("retries when the resolver fails for another reason", async () => {
        const s = setup({ answer: new Error("boom") });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });
        expect(s.connectionService.recordAuthError).not.toHaveBeenCalled();
    });

    it("does nothing when no order is due", async () => {
        const s = setup({ due: [] });

        await expect(run(s)).resolves.toEqual({
            resolved: 0,
            retry: 0,
            unresolved: 0,
            skipped: 0,
            throttled: 0,
            held: 0,
            dropped: 0,
        });
        expect(s.purchaseRepository.findWebhooksByIds).not.toHaveBeenCalled();
    });
});

describe("SubscriptionResolutionOrchestrator: outage grace", () => {
    const withheldPlanOrder = (over: Partial<PurchaseSelect> = {}) =>
        purchase({
            createdAt: createdAgo(3 * DAY_MS),
            subscription: {
                state: "pending",
                attempts: 4,
                nextAttemptAt: null,
                candidate: "selling_plan",
            },
            ...over,
        });

    it("does not give up a throttled order of a backlog before 7 days", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(300_000),
            due: [
                withheldPlanOrder({ id: "purchase-1" }),
                withheldPlanOrder({ id: "purchase-2", externalId: "order-2" }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({
            throttled: 2,
            unresolved: 0,
        });

        for (const id of ["purchase-1", "purchase-2"]) {
            expect(
                s.purchaseRepository.updateSubscription
            ).toHaveBeenCalledWith(
                id,
                expect.objectContaining({ state: "pending", attempts: 4 })
            );
        }
    });

    it("gives up a throttled order once it is 7 days old", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(300_000),
            due: [withheldPlanOrder({ createdAt: createdAgo(8 * DAY_MS) })],
        });

        await expect(run(s)).resolves.toMatchObject({
            throttled: 0,
            unresolved: 1,
        });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({
                state: "unresolved",
                reason: "provider_throttled",
            })
        );
    });

    it("keeps asking a working provider's unknown order for a day only", async () => {
        const s = setup({
            answer: UNKNOWN,
            due: [withheldPlanOrder({ createdAt: createdAgo(2 * DAY_MS) })],
            interaction: { id: "interaction-1" },
        });

        await expect(run(s)).resolves.toMatchObject({ unresolved: 1 });
    });

    it("waits for an order's other failures for 7 days", async () => {
        const s = setup({
            answer: new Error("boom"),
            due: [withheldPlanOrder({ createdAt: createdAgo(6 * DAY_MS) })],
        });

        await expect(run(s)).resolves.toMatchObject({
            retry: 1,
            unresolved: 0,
        });
    });

    it("drains a backlog oldest first", async () => {
        const s = setup({
            due: [
                purchase({
                    id: "oldest",
                    externalId: "order-1",
                    createdAt: createdAgo(5 * DAY_MS),
                }),
                purchase({
                    id: "middle",
                    externalId: "order-2",
                    createdAt: createdAgo(3 * DAY_MS),
                }),
                purchase({
                    id: "newest",
                    externalId: "order-3",
                    createdAt: createdAgo(DAY_MS),
                }),
            ],
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 3 });

        expect(
            s.resolveBatch.mock.calls[0]?.[0].map((order) => order.externalId)
        ).toEqual(["order-1", "order-2", "order-3"]);
    });

    it("defers a whole backlog without giving it up when Recharge throttles its lookup", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(120_000),
            due: [
                purchase({
                    id: "first",
                    externalId: "order-1",
                    createdAt: createdAgo(5 * DAY_MS),
                }),
                purchase({
                    id: "second",
                    externalId: "order-2",
                    createdAt: createdAgo(4 * DAY_MS),
                }),
            ],
        });
        const nextAttemptAt = new Date(NOW.getTime() + 120_000).toISOString();

        await expect(run(s)).resolves.toMatchObject({
            throttled: 2,
            unresolved: 0,
        });

        for (const id of ["first", "second"]) {
            expect(
                s.purchaseRepository.updateSubscription
            ).toHaveBeenCalledWith(
                id,
                expect.objectContaining({
                    state: "pending",
                    attempts: 0,
                    nextAttemptAt,
                })
            );
        }
        expect(s.resolveBatch).toHaveBeenCalledOnce();
    });

    it("lets a renewal see the checkout resolved earlier in the same run", async () => {
        const checkout = purchase({
            id: "checkout",
            externalId: "order-checkout",
            createdAt: createdAgo(5 * DAY_MS),
        });
        const earlier = purchase({
            id: "earlier",
            externalId: "order-earlier",
            identityGroupId: null,
            createdAt: createdAgo(6 * DAY_MS),
        });
        const renewal = purchase({
            id: "renewal",
            externalId: "order-renewal",
            identityGroupId: null,
            createdAt: createdAgo(4 * DAY_MS),
        });
        const s = setup({
            due: [earlier, checkout, renewal],
            answer: answer({ kind: "renewal" }),
            hasPlan: true,
        });
        const resolvedCheckout = purchase({
            id: "checkout",
            identityGroupId: "group-buyer",
            subscription: {
                state: "resolved",
                attempts: 1,
                nextAttemptAt: null,
                kind: "checkout",
                providerSubscriptionIds: ["sub-1"],
                cyclesCovered: 1,
                merchandiseAmount: 27,
            },
        });
        s.purchaseRepository.findLinkedSubscriptionOrders
            .mockResolvedValueOnce([])
            .mockResolvedValue([resolvedCheckout]);

        await expect(run(s)).resolves.toMatchObject({
            skipped: 1,
            resolved: 2,
        });

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({
                purchaseId: "renewal",
                identityGroupId: "group-buyer",
            })
        );
    });

    it("creates a renewal's interaction once when the same backlog is drained twice", async () => {
        const renewal = purchase({
            identityGroupId: null,
            createdAt: createdAgo(3 * DAY_MS),
        });
        const s = setup({
            due: [renewal],
            answer: answer({ kind: "renewal" }),
            linked: [
                purchase({ id: "checkout", identityGroupId: "group-first" }),
            ],
        });
        s.interactionLogRepository.findPurchaseByExternalId
            .mockResolvedValueOnce(null)
            .mockResolvedValue({ id: "interaction-new" });

        await run(s);
        await run(s);

        expect(s.creator.create).toHaveBeenCalledOnce();
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith(
            "interaction-new",
            expect.objectContaining({ kind: "renewal" }),
            expect.objectContaining({ close: false })
        );
    });

    it("dates a backfilled renewal's interaction at its order, not at the drain", async () => {
        const createdAt = createdAgo(3 * DAY_MS);
        const s = setup({
            due: [purchase({ identityGroupId: "group-own", createdAt })],
            answer: answer({ kind: "renewal" }),
        });

        await run(s);

        expect(s.creator.create).toHaveBeenCalledWith(
            expect.objectContaining({ createdAt })
        );
    });
});
