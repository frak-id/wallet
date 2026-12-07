import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MerchantWebhook, PurchaseSelect } from "../domain/purchases";
import {
    type ResolvedSubscriptionOrder,
    SubscriptionAuthError,
    type SubscriptionOrderRef,
    SubscriptionRateLimitError,
    SubscriptionUnavailableError,
} from "../domain/purchases/subscription/types";
import { SubscriptionResolutionOrchestrator } from "./SubscriptionResolutionOrchestrator";

const { emit, track } = vi.hoisted(() => ({ emit: vi.fn(), track: vi.fn() }));

vi.mock("@backend-infrastructure", () => ({
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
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

type Setup = {
    due?: PurchaseSelect[];
    webhooks?: MerchantWebhook[];
    answer?: ResolvedSubscriptionOrder | "retry" | Error;
    connected?: boolean;
    interaction?: { id: string } | null;
    linked?: PurchaseSelect[];
    hasPlan?: boolean;
    dropped?: number;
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
            .mockResolvedValue(options.dropped ?? 0),
        findWebhookIdsWithUnclaimedSubscriptions: vi
            .fn()
            .mockResolvedValue(options.staleWebhookIds ?? []),
    };
    const assetLogRepository = {
        hasPlan: vi.fn().mockResolvedValue(options.hasPlan ?? true),
    };
    const resolve = vi.fn(async (_order?: SubscriptionOrderRef) => {
        const result = options.answer ?? answer();
        if (result instanceof Error) throw result;
        return result;
    });
    const connectionService = {
        resolveProvider: vi.fn(async () => {
            if (options.loadError) throw options.loadError;
            if (options.unreadable) return "unreadable";
            return options.connected === false
                ? null
                : { resolver: { resolve }, token: "token" };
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
        resolve,
    };
}

const run = (s: ReturnType<typeof setup>) =>
    s.orchestrator.resolveDue({ limit: 10 });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    emit.mockClear();
    track.mockClear();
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
            { close: false }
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
            { close: false }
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
            { close: true }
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
        ).toHaveBeenCalledWith("interaction-1", null, { close: false });
        expect(emit).toHaveBeenCalledWith("newInteraction");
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
        ).toHaveBeenCalledWith("interaction-late", null, { close: true });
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
            { close: false }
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
        expect(s.resolve).toHaveBeenCalled();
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

        expect(s.resolve).not.toHaveBeenCalled();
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

        expect(s.resolve).not.toHaveBeenCalled();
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

        expect(s.resolve).not.toHaveBeenCalled();
    });

    it("asks a linked order without checking for a plan", async () => {
        const s = setup({ interaction: { id: "interaction-1" } });

        await run(s);

        expect(s.assetLogRepository.hasPlan).not.toHaveBeenCalled();
        expect(s.resolve).toHaveBeenCalled();
    });

    it("drops the orders nobody can earn on before resolving the rest", async () => {
        const s = setup({ due: [], dropped: 4 });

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

        expect(s.resolve).toHaveBeenCalledTimes(1);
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

    it("caps a Retry-After of hours at the backoff cap", async () => {
        const s = setup({
            answer: new SubscriptionRateLimitError(10 * 60 * 60 * 1000),
        });

        await run(s);

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                nextAttemptAt: new Date(
                    NOW.getTime() + 2 * 60 * 60 * 1000
                ).toISOString(),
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
        s.resolve.mockRejectedValueOnce(new SubscriptionRateLimitError(2000));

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

        expect(s.resolve).toHaveBeenCalledTimes(1);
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
        expect(s.resolve).not.toHaveBeenCalled();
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

        expect(s.resolve).toHaveBeenCalledTimes(1);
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
        s.resolve.mockImplementationOnce(async () => {
            vi.setSystemTime(new Date(NOW.getTime() + 45_000));
            return answer();
        });

        await expect(run(s)).resolves.toMatchObject({ resolved: 1 });

        expect(s.resolve).toHaveBeenCalledTimes(1);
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
            answer: "retry",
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

describe("SubscriptionResolutionOrchestrator: retries", () => {
    it("retries after one minute, then backs off", async () => {
        const first = setup({ answer: "retry" });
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
            answer: "retry",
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
            answer: "retry",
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
            answer: "retry",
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
            }
        );
        expect(
            s.interactionLogRepository.setPurchaseSubscription
        ).toHaveBeenCalledWith("interaction-1", null, { close: false });
    });

    it("gives up on a possible renewal after 24 hours by closing its interaction without a reward", async () => {
        const s = setup({
            answer: "retry",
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
        ).toHaveBeenCalledWith("interaction-1", null, { close: true });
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

        expect(s.resolve).not.toHaveBeenCalled();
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
        ).toHaveBeenCalledWith("interaction-1", null, { close: true });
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
        ).toHaveBeenCalledWith("interaction-1", null, { close: false });
    });

    it("records a credential integrity failure on the merchant and retries", async () => {
        const s = setup({ unreadable: true });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.connectionService.recordAuthError).toHaveBeenCalledWith(
            webhook
        );
        expect(s.resolve).not.toHaveBeenCalled();
    });

    it("retries without recording an error when the credentials cannot be loaded", async () => {
        const s = setup({ loadError: new Error("kms down") });

        await expect(run(s)).resolves.toMatchObject({ retry: 1 });

        expect(s.connectionService.recordAuthError).not.toHaveBeenCalled();
        expect(s.resolve).not.toHaveBeenCalled();
    });

    it("lets the resolver ask whether another order already counted a charge", async () => {
        const s = setup({ chargeCounted: true });
        s.resolve.mockImplementationOnce(async (ref) => {
            await ref?.isChargeCounted("charge-9");
            return answer();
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

        await expect(run(s)).resolves.toMatchObject({ throttled: 1 });

        expect(s.purchaseRepository.updateSubscription).toHaveBeenCalledWith(
            "purchase-1",
            expect.objectContaining({ state: "unresolved" })
        );
    });

    it("keeps asking a working provider's unknown order for a day only", async () => {
        const s = setup({
            answer: "retry",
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
            s.resolve.mock.calls.map(([order]) => order?.externalId)
        ).toEqual(["order-1", "order-2", "order-3"]);
    });

    it("defers the rest of a backlog without giving it up when Recharge throttles mid-drain", async () => {
        const s = setup({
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
                purchase({
                    id: "third",
                    externalId: "order-3",
                    createdAt: createdAgo(3 * DAY_MS),
                }),
            ],
        });
        s.resolve
            .mockResolvedValueOnce(answer())
            .mockRejectedValueOnce(new SubscriptionRateLimitError(120_000));
        const nextAttemptAt = new Date(NOW.getTime() + 120_000).toISOString();

        await expect(run(s)).resolves.toMatchObject({
            resolved: 1,
            throttled: 2,
            unresolved: 0,
        });

        for (const id of ["second", "third"]) {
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
        expect(s.resolve).toHaveBeenCalledTimes(2);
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
            { close: false }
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
