import { eventEmitter, productEvents } from "@backend-infrastructure";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CampaignRuleSelect } from "../../domain/campaign/db/schema";
import type {
    RewardDefinition,
    SubscriptionRule,
} from "../../domain/campaign/types";
import type { AssetLogSelect } from "../../domain/rewards/db/schema";
import type { SubscriptionCycle } from "../../domain/rewards/repositories/InteractionLogRepository";
import { db } from "../../infrastructure/persistence/postgres";
import { SubscriptionPlanOrchestrator } from "./SubscriptionPlanOrchestrator";

vi.mock("../../infrastructure/persistence/postgres", () => ({
    db: {
        transaction: vi.fn(async (fn: (tx: object) => Promise<unknown>) =>
            fn({})
        ),
    },
}));

const MERCHANT = "merchant-1";
const REFEREE = "referee-group";
const CAMPAIGN = "campaign-1";
const ANCHOR = "checkout-1";
const TOKEN = "0x0000000000000000000000000000000000000001";
const DAY = 86_400_000;
const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * DAY);

const cycle = (
    id: string,
    at: number,
    over: Partial<SubscriptionCycle> = {}
): SubscriptionCycle => ({
    interactionLogId: id,
    kind: id === ANCHOR ? "checkout" : "renewal",
    paidAt: day(at),
    cyclesCovered: 1,
    merchandiseAmount: 30,
    currency: "EUR",
    ...over,
});

/** The cycle a step is released for when each cycle earns one step. */
const cycleOfStep = (step: number) => (step === 1 ? ANCHOR : `r${step - 1}`);

const row = (step: number, over: Partial<AssetLogSelect> = {}) =>
    ({
        id: `row-${over.recipientType ?? "referee"}-${step}${over.status === "expired" ? "-x" : ""}`,
        identityGroupId: REFEREE,
        merchantId: MERCHANT,
        campaignRuleId: CAMPAIGN,
        interactionLogId: ANCHOR,
        assetType: "token",
        amount: "5",
        tokenAddress: TOKEN,
        recipientType: "referee",
        recipientWallet: null,
        referralLinkId: null,
        planStep: step,
        status: "pending",
        heldAt: day(0),
        releasedAt: null,
        cancelledAt: null,
        expiresAt: day(90),
        availableAt: null,
        planCycleId: over.releasedAt ? cycleOfStep(step) : null,
        ...over,
    }) as AssetLogSelect;

const fixedPlan: RewardDefinition[] = [
    {
        recipient: "referee",
        type: "token",
        amountType: "fixed",
        amount: 5,
        cycles: { from: 1, to: 4 },
    },
];

const percentagePlan: RewardDefinition[] = [
    {
        recipient: "referee",
        type: "token",
        amountType: "percentage",
        percent: 10,
        percentOf: "purchase_amount",
        cycles: { from: 1, to: 4 },
    },
];

type Setup = {
    rows: AssetLogSelect[];
    cycles: SubscriptionCycle[];
    rewards?: RewardDefinition[];
    lockupSeconds?: number;
    budget?: boolean;
    price?: { converted: true; amount: number } | "defer" | "error";
    subscription?: SubscriptionRule;
    /** Token units per unit of order currency; `"unavailable"` has no rate. */
    fx?: number | "unavailable";
    noMerchantToken?: boolean;
    campaignStatus?: string;
    /** `price` fixes what the calculator answers; this one rejects the insert of a re-armed row. */
    insertFails?: boolean;
};

function setup(options: Setup) {
    const campaign = {
        id: CAMPAIGN,
        status: options.campaignStatus ?? "active",
        expiresAt: null,
        rule: {
            trigger: "purchase",
            conditions: [],
            rewards: options.rewards ?? fixedPlan,
            subscription: options.subscription ?? { inactivityDays: 60 },
            defaultLockupSeconds: options.lockupSeconds,
        },
    } as unknown as CampaignRuleSelect;

    const assetLogs = {
        findPlanRows: vi.fn().mockResolvedValue(options.rows),
        extendHeldExpiry: vi.fn().mockResolvedValue(undefined),
        releaseHeld: vi.fn(async (items: { id: string }[]) =>
            items.map((item) => item.id)
        ),
        reholdReleased: vi.fn(async (ids: string[]) => ids.length),
        insertPlanRows: vi.fn(async (_tx: unknown, rows: object[]) => {
            if (options.insertFails) {
                throw new Error(
                    "duplicate key value violates unique constraint"
                );
            }
            return rows.map((r, i) => ({
                ...r,
                id: `new-${i}`,
                releasedAt: null,
                cancelledAt: null,
            }));
        }),
        updatePlanRowAmount: vi.fn().mockResolvedValue(undefined),
        hasPlan: vi.fn().mockResolvedValue(true),
    };
    const interactions = {
        findCountedCycles: vi.fn().mockResolvedValue(options.cycles),
    };
    const campaigns = {
        findById: vi.fn().mockResolvedValue(campaign),
        consumeBudget: vi.fn().mockResolvedValue({
            success: options.budget !== false,
        }),
        restoreBudget: vi.fn().mockResolvedValue(undefined),
    };
    const calculator = {
        calculate: vi.fn(async () => {
            const price = options.price;
            if (price === "defer") {
                return {
                    success: false,
                    defer: true,
                    reason: "fx_rate_unavailable",
                };
            }
            if (price === "error") return { success: false, error: "nope" };
            return {
                success: true,
                amount: price?.amount ?? 5,
                token: TOKEN,
            };
        }),
    };
    const pricing = {
        getTokenPrice: vi.fn().mockResolvedValue({ eur: 1 }),
        convertFiatToTokenAmount: vi.fn(
            async ({ fiatAmount }: { fiatAmount: number }) =>
                options.fx === "unavailable"
                    ? { converted: false, reason: "fx_rate_unavailable" }
                    : {
                          converted: true,
                          tokenAmount: fiatAmount * (options.fx ?? 1),
                      }
        ),
    };
    const orchestrator = new SubscriptionPlanOrchestrator(
        assetLogs as never,
        interactions as never,
        campaigns as never,
        {
            getDefaultRewardToken: vi
                .fn()
                .mockResolvedValue(options.noMerchantToken ? null : TOKEN),
        } as never,
        calculator as never,
        {
            getWalletForGroup: vi.fn().mockResolvedValue("0xWallet"),
        } as never,
        pricing as never
    );
    return { orchestrator, assetLogs, campaigns, calculator, pricing };
}

const sync = (
    s: ReturnType<typeof setup>,
    options?: { notifyUnlocks?: boolean; refundedInteractionId?: string }
) => s.orchestrator.syncPlan(MERCHANT, REFEREE, options);

const releasedIds = (s: ReturnType<typeof setup>) =>
    (
        s.assetLogs.releaseHeld.mock.calls[0]?.[0] as
            | { id: string }[]
            | undefined
    )?.map((item) => item.id) ?? [];

beforeEach(() => {
    vi.mocked(eventEmitter.emit).mockClear();
});

describe("syncPlan: steps earned", () => {
    it("releases the first step of a fresh plan and keeps the rest held", async () => {
        const s = setup({
            rows: [row(1), row(2), row(3), row(4)],
            cycles: [cycle(ANCHOR, 0)],
        });

        const result = await sync(s);

        expect(releasedIds(s)).toEqual(["row-referee-1"]);
        expect(result).toEqual({ deferred: false, unreleased: false });
    });

    it("releases a step per renewal paid", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3), row(4)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
        });

        await sync(s);

        expect(releasedIds(s)).toEqual(["row-referee-2"]);
    });

    it("unlocks three steps at once for a prepaid charge, each on a third of it", async () => {
        const s = setup({
            rows: [row(1), row(2), row(3), row(4)],
            cycles: [
                cycle(ANCHOR, 0, { cyclesCovered: 3, merchandiseAmount: 90 }),
            ],
        });

        await sync(s, { notifyUnlocks: false });

        expect(releasedIds(s)).toEqual([
            "row-referee-1",
            "row-referee-2",
            "row-referee-3",
        ]);
    });

    it("does not advance on a cycle that was not counted", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3)],
            cycles: [cycle(ANCHOR, 0)],
        });

        await sync(s);

        expect(s.assetLogs.releaseHeld).toHaveBeenCalledWith(
            [],
            expect.anything(),
            {}
        );
    });

    it("is idempotent: a second sync finds nothing left to do", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3)],
            cycles: [cycle(ANCHOR, 0)],
        });

        const first = await sync(s);
        const second = await sync(s);

        expect(first).toEqual(second);
        expect(s.assetLogs.releaseHeld).toHaveBeenCalledWith(
            [],
            expect.anything(),
            {}
        );
        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
        expect(s.assetLogs.insertPlanRows).not.toHaveBeenCalled();
    });

    it("does nothing without a plan", async () => {
        const s = setup({ rows: [], cycles: [cycle(ANCHOR, 0)] });

        await expect(sync(s)).resolves.toEqual({
            deferred: false,
            unreleased: false,
        });
        expect(s.assetLogs.releaseHeld).not.toHaveBeenCalled();
    });

    it("waits for the campaign lockup after the cycle was paid", async () => {
        const s = setup({
            rows: [row(1)],
            cycles: [cycle(ANCHOR, 10)],
            lockupSeconds: 7 * 86_400,
        });

        await sync(s);

        expect(s.assetLogs.releaseHeld.mock.calls[0]?.[0]).toEqual([
            { id: "row-referee-1", planCycleId: ANCHOR, availableAt: day(17) },
        ]);
    });
});

describe("syncPlan: refunds", () => {
    it("takes the step of a refunded cycle back while it is unpaid", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(30) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
        });

        await sync(s, { refundedInteractionId: "r1" });

        expect(s.assetLogs.reholdReleased).toHaveBeenCalledWith(
            ["row-referee-2"],
            {}
        );
    });

    it("leaves a settled step paid", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(30), status: "settled" }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
        });

        await sync(s, { refundedInteractionId: "r1" });

        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
    });

    it("earns nothing once the checkout was refunded", async () => {
        const s = setup({
            rows: [row(1, { status: "cancelled" })],
            cycles: [cycle("r1", 30)],
        });

        await sync(s);

        expect(s.assetLogs.releaseHeld).not.toHaveBeenCalled();
        expect(s.assetLogs.extendHeldExpiry).not.toHaveBeenCalled();
    });

    it("does not take a step back whose cycle was not refunded when the rate moved", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(30) }),
            ],
            cycles: [
                cycle(ANCHOR, 0, { currency: "USD" }),
                cycle("r1", 30, { merchandiseAmount: 40, currency: "USD" }),
                cycle("r2", 60, { merchandiseAmount: 10, currency: "USD" }),
            ],
            subscription: {
                inactivityDays: 60,
                stepBy: "amount",
                stepAmount: 30,
            },
            fx: 0.5,
        });

        await sync(s, { refundedInteractionId: "r2" });

        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
    });

    it("never takes a released step back on an ordinary sync", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(30) }),
            ],
            cycles: [cycle(ANCHOR, 0)],
        });

        await sync(s);

        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
    });
});

describe("syncPlan: inactivity", () => {
    it("pushes the held steps' expiry to the last paid cycle plus the window", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
        });

        await sync(s);

        expect(s.assetLogs.extendHeldExpiry).toHaveBeenCalledWith(
            {},
            ["row-referee-2", "row-referee-3"],
            day(90)
        );
    });

    it("re-arms the expired steps when the subscriber comes back, budget permitting", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { status: "expired", cancelledAt: day(70) }),
                row(3, { status: "expired", cancelledAt: day(70) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
        });

        await sync(s);

        expect(s.campaigns.consumeBudget).toHaveBeenCalledWith(
            CAMPAIGN,
            10,
            {}
        );
        expect(s.assetLogs.insertPlanRows.mock.calls[0]?.[1]).toEqual([
            expect.objectContaining({ planStep: 2, expiresAt: day(260) }),
            expect.objectContaining({ planStep: 3, expiresAt: day(260) }),
        ]);
    });

    it("resumes from the step reached: a re-armed step already earned is released", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { status: "expired", cancelledAt: day(70) }),
                row(3, { status: "expired", cancelledAt: day(70) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
        });

        await sync(s);

        expect(releasedIds(s)).toEqual(["new-0"]);
    });

    it("re-arms a step whose renewal was paid in time but synced after the expiry job", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, {
                    status: "expired",
                    expiresAt: day(60),
                    cancelledAt: day(61),
                }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("late", 59)],
        });

        await sync(s);

        expect(s.assetLogs.insertPlanRows.mock.calls[0]?.[1]).toEqual([
            expect.objectContaining({ planStep: 2, expiresAt: day(119) }),
        ]);
    });

    it("skips the re-arm when the budget is short, and keeps nothing reserved", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { status: "expired", cancelledAt: day(70) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
            budget: false,
        });

        await sync(s);

        expect(s.assetLogs.insertPlanRows).not.toHaveBeenCalled();
        expect(s.campaigns.restoreBudget).not.toHaveBeenCalled();
    });
});

describe("syncPlan: several plans of one group", () => {
    const SECOND = "checkout-2";
    const second = (step: number, over: Partial<AssetLogSelect> = {}) =>
        row(step, {
            id: `p2-${over.recipientType ?? "referee"}-${step}`,
            interactionLogId: SECOND,
            planCycleId: over.releasedAt && step === 1 ? SECOND : null,
            ...over,
        });
    const allReleased = (s: ReturnType<typeof setup>) =>
        s.assetLogs.releaseHeld.mock.calls.flatMap((call) =>
            (call[0] as { id: string }[]).map((item) => item.id)
        );

    it("releases the steps each plan earned since its own checkout", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2),
                row(3),
                second(1),
                second(2),
                second(3),
            ],
            cycles: [cycle(ANCHOR, 0), cycle(SECOND, 10), cycle("r1", 40)],
        });

        await sync(s);

        expect(allReleased(s)).toEqual([
            "row-referee-2",
            "row-referee-3",
            "p2-referee-1",
            "p2-referee-2",
        ]);
    });

    it("releases the next step of both plans on the next counted cycle", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(10), planCycleId: SECOND }),
                row(3),
                second(1, { releasedAt: day(10) }),
                second(2),
                second(3),
            ],
            cycles: [cycle(ANCHOR, 0), cycle(SECOND, 10), cycle("r1", 40)],
        });

        await sync(s);

        expect(allReleased(s)).toEqual(["row-referee-3", "p2-referee-2"]);
    });

    it("counts no cycle paid before a plan's own checkout", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2),
                second(1),
                second(2),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30), cycle(SECOND, 50)],
        });

        await sync(s);

        expect(allReleased(s)).toEqual(["row-referee-2", "p2-referee-1"]);
    });

    it("wakes a dormant plan and extends the live one in the same sync", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { status: "expired", cancelledAt: day(70) }),
                second(1, { releasedAt: day(10) }),
                second(2),
                second(3),
            ],
            cycles: [cycle(ANCHOR, 0), cycle(SECOND, 10), cycle("resub", 200)],
        });

        await sync(s);

        expect(s.assetLogs.insertPlanRows).toHaveBeenCalledOnce();
        expect(s.assetLogs.insertPlanRows.mock.calls[0]?.[1]).toEqual([
            expect.objectContaining({
                interactionLogId: ANCHOR,
                planStep: 2,
                expiresAt: day(260),
            }),
        ]);
        expect(s.assetLogs.extendHeldExpiry).toHaveBeenCalledWith(
            {},
            ["p2-referee-2", "p2-referee-3"],
            day(260)
        );
    });

    it("leaves a refunded plan alone and takes back only the steps of its cycle", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(10) }),
                second(1, { status: "cancelled", cancelledAt: day(11) }),
                second(2),
            ],
            cycles: [cycle(ANCHOR, 0), cycle(SECOND, 10)],
        });

        await sync(s, { refundedInteractionId: SECOND });

        expect(s.assetLogs.reholdReleased).toHaveBeenCalledOnce();
        expect(s.assetLogs.reholdReleased).toHaveBeenCalledWith(
            ["row-referee-2"],
            {}
        );
    });

    it("sends one push to a recipient whose two plans both unlocked a step", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2),
                second(1, { releasedAt: day(5) }),
                second(2),
            ],
            cycles: [cycle(ANCHOR, 0), cycle(SECOND, 5), cycle("r1", 30)],
        });

        await sync(s);

        expect(eventEmitter.emit).toHaveBeenCalledOnce();
        expect(eventEmitter.emit).toHaveBeenCalledWith(
            "notification",
            expect.objectContaining({
                notifications: [
                    expect.objectContaining({ rewardCount: 2, eurAmount: 10 }),
                ],
            })
        );
    });
});

describe("syncPlan: a closed campaign", () => {
    const resub = {
        rows: [
            row(1, { releasedAt: day(0), status: "settled" }),
            row(2, { status: "expired", cancelledAt: day(70) }),
        ],
        cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
        campaignStatus: "archived",
    };

    it("does not re-arm, so spends no new budget", async () => {
        const s = setup(resub);

        await sync(s);

        expect(s.assetLogs.insertPlanRows).not.toHaveBeenCalled();
        expect(s.campaigns.consumeBudget).not.toHaveBeenCalled();
    });

    it("still releases the steps it already reserved", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            campaignStatus: "paused",
        });

        await sync(s);

        expect(releasedIds(s)).toEqual(["row-referee-2"]);
    });

    it("keeps a step at its estimate instead of reserving a rise, but still gives a fall back", async () => {
        const rows = [
            row(1, { releasedAt: day(0) }),
            row(2, { amount: "3" }),
            row(3, { amount: "3" }),
        ];
        const cycles = [cycle(ANCHOR, 0), cycle("r1", 30), cycle("r2", 60)];
        const rise = setup({
            rows,
            cycles,
            rewards: percentagePlan,
            price: { converted: true, amount: 4 },
            campaignStatus: "archived",
        });
        const fall = setup({
            rows,
            cycles,
            rewards: percentagePlan,
            price: { converted: true, amount: 2 },
            campaignStatus: "archived",
        });

        await sync(rise);
        await sync(fall);

        expect(rise.campaigns.consumeBudget).not.toHaveBeenCalled();
        expect(rise.assetLogs.updatePlanRowAmount).not.toHaveBeenCalled();
        expect(fall.campaigns.restoreBudget).toHaveBeenCalledWith(
            CAMPAIGN,
            [
                expect.objectContaining({ amount: 1 }),
                expect.objectContaining({ amount: 1 }),
            ],
            {}
        );
    });
});

describe("syncPlan: re-pricing", () => {
    const plan = (over: Partial<Setup> = {}) =>
        setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { amount: "3" }),
                row(3, { amount: "3" }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            rewards: percentagePlan,
            ...over,
        });

    it("reserves the difference when the paid cycle is worth more", async () => {
        const s = plan({ price: { converted: true, amount: 4 } });

        await sync(s);

        expect(s.campaigns.consumeBudget).toHaveBeenCalledWith(CAMPAIGN, 1, {});
        expect(s.assetLogs.updatePlanRowAmount).toHaveBeenCalledWith(
            {},
            "row-referee-2",
            "4"
        );
    });

    it("reserves every rise of the campaign in one consumption", async () => {
        const s = plan({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { amount: "3" }),
                row(2, { amount: "3", recipientType: "referrer" }),
            ],
            rewards: [
                ...percentagePlan,
                { ...percentagePlan[0], recipient: "referrer" } as never,
            ],
            price: { converted: true, amount: 4 },
        });

        await sync(s);

        expect(s.campaigns.consumeBudget).toHaveBeenCalledOnce();
        expect(s.campaigns.consumeBudget).toHaveBeenCalledWith(CAMPAIGN, 2, {});
    });

    it("gives the difference back when it is worth less", async () => {
        const s = plan({ price: { converted: true, amount: 2 } });

        await sync(s);

        expect(s.assetLogs.updatePlanRowAmount).toHaveBeenCalledWith(
            {},
            "row-referee-2",
            "2"
        );
        expect(s.campaigns.restoreBudget).toHaveBeenCalledWith(
            CAMPAIGN,
            [expect.objectContaining({ amount: 1 })],
            {}
        );
    });

    it("keeps the reserved amount when the budget is short for the rise", async () => {
        const s = plan({
            price: { converted: true, amount: 4 },
            budget: false,
        });

        await sync(s);

        expect(s.assetLogs.updatePlanRowAmount).not.toHaveBeenCalled();
        expect(releasedIds(s)).toEqual(["row-referee-2"]);
    });

    it("never re-prices a step priced on its own checkout", async () => {
        const s = setup({
            rows: [row(1, { amount: "3" })],
            cycles: [cycle(ANCHOR, 0)],
            rewards: percentagePlan,
            price: { converted: true, amount: 9 },
        });

        await sync(s);

        expect(s.calculator.calculate).not.toHaveBeenCalled();
    });

    it("never re-prices a fixed step", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
        });

        await sync(s);

        expect(s.calculator.calculate).not.toHaveBeenCalled();
    });

    it("defers the whole sync, applying nothing, when the cycle cannot be priced", async () => {
        const s = plan({ price: "defer" });

        const result = await sync(s);

        expect(result).toEqual({ deferred: true, unreleased: false });
        expect(s.assetLogs.releaseHeld).not.toHaveBeenCalled();
        expect(s.assetLogs.updatePlanRowAmount).not.toHaveBeenCalled();
    });

    it("prices every step before the transaction opens", async () => {
        const s = plan({ price: { converted: true, amount: 4 } });
        const order: string[] = [];
        s.calculator.calculate.mockImplementation(async () => {
            order.push("price");
            return { success: true, amount: 4, token: TOKEN };
        });
        vi.mocked(db.transaction).mockImplementationOnce(async (fn) => {
            order.push("tx");
            return fn({} as never);
        });

        await sync(s);

        expect(order).toEqual(["price", "tx"]);
    });

    it("prices a step on the token its row was created in", async () => {
        const other = "0x0000000000000000000000000000000000000002";
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { amount: "3", tokenAddress: other }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            rewards: percentagePlan,
        });

        await sync(s);

        expect(s.calculator.calculate).toHaveBeenCalledWith(
            expect.objectContaining({ token: other }),
            expect.anything(),
            TOKEN
        );
    });

    it("rolls back through the transaction when a re-arm fails after its budget was taken", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { status: "expired", cancelledAt: day(70) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
            insertFails: true,
        });

        await expect(sync(s)).rejects.toThrow("unique constraint");
        expect(s.campaigns.consumeBudget).toHaveBeenCalledWith(CAMPAIGN, 5, {});
        expect(s.campaigns.restoreBudget).not.toHaveBeenCalled();
    });

    it("keeps the estimate when the cycle cannot be priced for good", async () => {
        const s = plan({ price: "error" });

        await sync(s);

        expect(s.assetLogs.updatePlanRowAmount).not.toHaveBeenCalled();
        expect(releasedIds(s)).toEqual(["row-referee-2"]);
    });
});

describe("syncPlan: notifications", () => {
    const renewal = () =>
        setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2),
                row(2, { recipientType: "referrer", identityGroupId: "ref" }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
        });

    it("tells each recipient once what a renewal unlocked", async () => {
        await sync(renewal());

        expect(eventEmitter.emit).toHaveBeenCalledWith(
            "notification",
            expect.objectContaining({
                type: "reward_step_unlocked",
                notifications: [
                    expect.objectContaining({ eurAmount: 5 }),
                    expect.objectContaining({ eurAmount: 5 }),
                ],
            })
        );
    });

    it("does not announce step 1 again when the creation sync is retried", async () => {
        const s = setup({
            rows: [row(1), row(1, { recipientType: "referrer" })],
            cycles: [cycle(ANCHOR, 0)],
        });

        await sync(s);

        expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it("announces a re-armed step 1 like any other unlock", async () => {
        const s = setup({
            rows: [row(1, { status: "expired", cancelledAt: day(70) })],
            cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
        });

        await sync(s);

        expect(eventEmitter.emit).toHaveBeenCalledOnce();
    });

    it("stays silent at plan creation, which has its own announcement", async () => {
        await sync(renewal(), { notifyUnlocks: false });

        expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it("tracks no unlock event at plan creation", async () => {
        vi.mocked(productEvents.track).mockClear();

        await sync(renewal(), { notifyUnlocks: false });

        expect(productEvents.track).not.toHaveBeenCalledWith(
            "subscription_step_unlocked",
            expect.anything(),
            expect.anything()
        );
    });

    it("stays silent when nothing unlocked", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [cycle(ANCHOR, 0)],
        });

        await sync(s);

        expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
});

describe("syncPlan: amount steps", () => {
    const amountPlan: SubscriptionRule = {
        inactivityDays: 60,
        stepBy: "amount",
        stepAmount: 30,
    };

    it("releases a step once its amount is paid across several orders", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3)],
            cycles: [
                cycle(ANCHOR, 0, { merchandiseAmount: 10 }),
                cycle("r1", 14, { merchandiseAmount: 12 }),
                cycle("r2", 21, { merchandiseAmount: 20 }),
            ],
            subscription: amountPlan,
        });

        await sync(s);

        expect(releasedIds(s)).toEqual(["row-referee-2"]);
    });

    it("converts each order to the reward token before counting it", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3)],
            cycles: [
                cycle(ANCHOR, 0, { currency: "USD" }),
                cycle("r1", 30, { merchandiseAmount: 25, currency: "USD" }),
            ],
            subscription: amountPlan,
            fx: 0.9,
        });

        await sync(s);

        expect(s.pricing.convertFiatToTokenAmount).toHaveBeenCalledWith({
            token: TOKEN,
            fiatAmount: 25,
            currency: "USD",
        });
        expect(releasedIds(s)).toEqual([]);
    });

    it("needs no exchange rate to earn the first step", async () => {
        const s = setup({
            rows: [row(1), row(2)],
            cycles: [cycle(ANCHOR, 0)],
            subscription: amountPlan,
            fx: "unavailable",
        });

        const result = await sync(s, { notifyUnlocks: false });

        expect(result).toEqual({ deferred: false, unreleased: false });
        expect(s.pricing.convertFiatToTokenAmount).not.toHaveBeenCalled();
    });

    it("converts every order before the transaction opens", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            subscription: amountPlan,
        });
        const order: string[] = [];
        s.pricing.convertFiatToTokenAmount.mockImplementation(async () => {
            order.push("fx");
            return { converted: true, tokenAmount: 30 };
        });
        vi.mocked(db.transaction).mockImplementationOnce(async (fn) => {
            order.push("tx");
            return fn({} as never);
        });

        await sync(s);

        expect(order).toEqual(["fx", "tx"]);
    });

    it("defers instead of counting fiat as token units when no token resolves", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), tokenAddress: null }),
                row(2, { tokenAddress: null }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            subscription: amountPlan,
            noMerchantToken: true,
        });

        await expect(sync(s)).resolves.toMatchObject({ deferred: true });
        expect(s.assetLogs.releaseHeld).not.toHaveBeenCalled();
    });

    it("keeps released steps when a rate rise lowers what was earned", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(30) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            subscription: amountPlan,
            fx: 0.5,
        });

        await sync(s);

        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
    });

    it("still takes a released step back when a refund lowers what was earned", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2, { releasedAt: day(30) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            subscription: amountPlan,
        });

        await sync(s, { refundedInteractionId: "r1" });

        expect(s.assetLogs.reholdReleased).toHaveBeenCalledWith(
            ["row-referee-2"],
            {}
        );
    });

    it("defers the whole sync when an order has no exchange rate", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            subscription: amountPlan,
            fx: "unavailable",
        });

        await expect(sync(s)).resolves.toMatchObject({ deferred: true });
        expect(s.assetLogs.releaseHeld).not.toHaveBeenCalled();
    });

    it("keeps every step at the amount priced when the plan started", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3)],
            cycles: [
                cycle(ANCHOR, 0),
                cycle("r1", 30, { merchandiseAmount: 90 }),
            ],
            rewards: percentagePlan,
            subscription: amountPlan,
            price: { converted: true, amount: 9 },
        });

        await sync(s);

        expect(s.calculator.calculate).not.toHaveBeenCalled();
        expect(s.assetLogs.updatePlanRowAmount).not.toHaveBeenCalled();
        expect(releasedIds(s)).toEqual(["row-referee-2", "row-referee-3"]);
    });

    it("keeps a plan alive on an order that earns no step yet", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [
                cycle(ANCHOR, 0),
                cycle("r1", 40, { merchandiseAmount: 5 }),
            ],
            subscription: amountPlan,
        });

        await sync(s);

        expect(s.assetLogs.extendHeldExpiry).toHaveBeenCalledWith(
            {},
            ["row-referee-2"],
            day(100)
        );
        expect(releasedIds(s)).toEqual([]);
    });
});

describe("syncPlan: duration steps", () => {
    const monthly: SubscriptionRule = {
        inactivityDays: 60,
        stepBy: "duration",
        stepDays: 30,
    };

    it("releases the months the subscriber has paid past", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2), row(3), row(4)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 42), cycle("r2", 63)],
            subscription: monthly,
        });

        await sync(s);

        expect(releasedIds(s)).toEqual(["row-referee-2", "row-referee-3"]);
        expect(s.pricing.convertFiatToTokenAmount).not.toHaveBeenCalled();
    });

    it("releases nothing more for payments within the first month", async () => {
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2)],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 10), cycle("r2", 20)],
            subscription: monthly,
        });

        await sync(s);

        expect(releasedIds(s)).toEqual([]);
    });
});

describe("syncPlan: a released step whose cycle changed", () => {
    const releasedFor = (step: number, cycleId: string, amount: string) =>
        row(step, { releasedAt: day(60), planCycleId: cycleId, amount });
    const items = (s: ReturnType<typeof setup>) =>
        s.assetLogs.releaseHeld.mock.calls.flatMap(
            (call) => call[0] as { id: string; planCycleId?: string }[]
        );
    /** Prices a step at 10 % of the payment it is priced on. */
    const priceOnPayment = (s: ReturnType<typeof setup>) =>
        s.calculator.calculate.mockImplementation((async (
            _definition: unknown,
            context: { purchase: { amount: number } }
        ) => ({
            success: true,
            amount: context.purchase.amount / 10,
            token: TOKEN,
        })) as never);

    describe("after the refund of a renewal that is not the latest", () => {
        const midRefund = (rewards: RewardDefinition[]) =>
            setup({
                rows: [
                    releasedFor(1, ANCHOR, "3"),
                    releasedFor(2, "r1", "10"),
                    releasedFor(3, "r2", "3"),
                ],
                cycles: [
                    cycle(ANCHOR, 0),
                    cycle("r1", 30, { merchandiseAmount: 100 }),
                    cycle("r2", 60),
                ],
                rewards,
            });

        it("takes back the step the refund un-earned and the one the next renewal now earns", async () => {
            const s = midRefund(percentagePlan);

            const result = await sync(s, { refundedInteractionId: "r1" });

            expect(s.assetLogs.reholdReleased).toHaveBeenCalledWith(
                ["row-referee-2", "row-referee-3"],
                {}
            );
            expect(items(s)).toEqual([]);
            expect(s.calculator.calculate).not.toHaveBeenCalled();
            expect(result).toEqual({ deferred: false, unreleased: true });
        });

        it("releases a fixed step again at once, for the renewal that now earns it, without a second unlock push", async () => {
            const s = midRefund(fixedPlan);

            const result = await sync(s, { refundedInteractionId: "r1" });

            expect(items(s)).toEqual([
                expect.objectContaining({
                    id: "row-referee-2",
                    planCycleId: "r2",
                }),
            ]);
            expect(result).toEqual({ deferred: false, unreleased: false });
            expect(eventEmitter.emit).not.toHaveBeenCalled();
        });

        it("prices the step on the renewal that now earns it, on the next ordinary sync", async () => {
            const s = setup({
                rows: [
                    releasedFor(1, ANCHOR, "3"),
                    row(2, { amount: "10" }),
                    row(3, { amount: "3" }),
                ],
                cycles: [cycle(ANCHOR, 0), cycle("r2", 60)],
                rewards: percentagePlan,
            });
            priceOnPayment(s);

            await sync(s);

            expect(s.assetLogs.updatePlanRowAmount).toHaveBeenCalledWith(
                {},
                "row-referee-2",
                "3"
            );
            expect(items(s)).toEqual([
                expect.objectContaining({
                    id: "row-referee-2",
                    planCycleId: "r2",
                }),
            ]);
        });
    });

    it("re-prices a step when an earlier renewal is resolved after a later one", async () => {
        const s = setup({
            rows: [
                releasedFor(1, ANCHOR, "3"),
                releasedFor(2, "feb", "10"),
                row(3, { amount: "5" }),
            ],
            cycles: [
                cycle(ANCHOR, 0),
                cycle("jan", 30),
                cycle("feb", 60, { merchandiseAmount: 100 }),
            ],
            rewards: percentagePlan,
        });
        priceOnPayment(s);

        await sync(s);

        expect(s.assetLogs.reholdReleased).toHaveBeenCalledWith(
            ["row-referee-2"],
            {}
        );
        expect(s.assetLogs.updatePlanRowAmount).toHaveBeenCalledWith(
            {},
            "row-referee-2",
            "3"
        );
        expect(s.assetLogs.updatePlanRowAmount).toHaveBeenCalledWith(
            {},
            "row-referee-3",
            "10"
        );
        expect(items(s)).toEqual([
            expect.objectContaining({
                id: "row-referee-2",
                planCycleId: "jan",
            }),
            expect.objectContaining({
                id: "row-referee-3",
                planCycleId: "feb",
            }),
        ]);
        expect(eventEmitter.emit).toHaveBeenCalledWith(
            "notification",
            expect.objectContaining({
                notifications: [expect.objectContaining({ rewardCount: 1 })],
            })
        );
    });

    it("leaves a paid step on the cycle it was paid for", async () => {
        const s = setup({
            rows: [
                releasedFor(1, ANCHOR, "3"),
                row(2, {
                    releasedAt: day(60),
                    planCycleId: "feb",
                    status: "settled",
                }),
                row(3),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("jan", 30), cycle("feb", 60)],
        });

        await sync(s);

        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
    });
});

describe("syncPlan: refund of a cycle plan", () => {
    const refunded = (over: Partial<Setup> = {}) =>
        setup({
            rows: [
                row(1, { releasedAt: day(0) }),
                row(2),
                row(3, { releasedAt: day(60) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30), cycle("r2", 60)],
            rewards: percentagePlan,
            price: "defer",
            ...over,
        });

    it("takes the refunded step back without pricing anything", async () => {
        const s = refunded();

        await expect(sync(s, { refundedInteractionId: "r2" })).resolves.toEqual(
            { deferred: false, unreleased: true }
        );

        expect(s.calculator.calculate).not.toHaveBeenCalled();
        expect(s.pricing.convertFiatToTokenAmount).not.toHaveBeenCalled();
        expect(s.assetLogs.reholdReleased).toHaveBeenCalledWith(
            ["row-referee-3"],
            {}
        );
    });

    it("leaves the held steps to the next sync, which prices them before releasing", async () => {
        const s = refunded();

        await sync(s, { refundedInteractionId: "r2" });

        expect(s.assetLogs.updatePlanRowAmount).not.toHaveBeenCalled();
        expect(releasedIds(s)).toEqual([]);
    });

    it("still releases an earned held step that needs no pricing, so it does not expire waiting", async () => {
        const s = refunded({ rewards: fixedPlan });

        await sync(s, { refundedInteractionId: "r2" });

        expect(releasedIds(s)).toEqual(["row-referee-2"]);
        expect(s.calculator.calculate).not.toHaveBeenCalled();
    });

    it("still prices an amount plan, whose steps count payments in token units", async () => {
        const s = refunded({
            rewards: fixedPlan,
            subscription: {
                inactivityDays: 60,
                stepBy: "amount",
                stepAmount: 30,
            },
        });

        await sync(s, { refundedInteractionId: "r2" });

        expect(s.pricing.convertFiatToTokenAmount).toHaveBeenCalled();
    });

    it("reports a step left held by an earlier run of the same refund", async () => {
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2),
                row(3),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r2", 60)],
            rewards: percentagePlan,
        });

        await expect(sync(s, { refundedInteractionId: "r1" })).resolves.toEqual(
            { deferred: false, unreleased: true }
        );

        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
        expect(s.assetLogs.releaseHeld.mock.calls.flatMap((c) => c[0])).toEqual(
            []
        );
        expect(s.calculator.calculate).not.toHaveBeenCalled();
    });

    it("does nothing when the plan has no unpaid step left", async () => {
        vi.mocked(db.transaction).mockClear();
        const s = setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { releasedAt: day(30), status: "settled" }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            rewards: percentagePlan,
        });

        await expect(sync(s, { refundedInteractionId: "r1" })).resolves.toEqual(
            { deferred: false, unreleased: false }
        );

        expect(db.transaction).not.toHaveBeenCalled();
        expect(s.calculator.calculate).not.toHaveBeenCalled();
        expect(s.assetLogs.reholdReleased).not.toHaveBeenCalled();
    });
});

describe("syncPlan: analytics events", () => {
    const rearm = () =>
        setup({
            rows: [
                row(1, { releasedAt: day(0), status: "settled" }),
                row(2, { status: "expired", cancelledAt: day(70) }),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("resub", 200)],
        });

    it("emits the re-arm event once the transaction committed", async () => {
        vi.mocked(productEvents.track).mockClear();

        await sync(rearm());

        expect(productEvents.track).toHaveBeenCalledWith(
            "subscription_plan_rearmed",
            null,
            { campaign_id: CAMPAIGN, steps: 1 }
        );
    });

    it("emits the re-price event after the commit, not before", async () => {
        vi.mocked(productEvents.track).mockClear();
        const s = setup({
            rows: [row(1, { releasedAt: day(0) }), row(2, { amount: "3" })],
            cycles: [cycle(ANCHOR, 0), cycle("r1", 30)],
            rewards: percentagePlan,
            price: { converted: true, amount: 4 },
        });
        vi.mocked(db.transaction).mockImplementationOnce(async (fn) => {
            const outcome = await fn({} as never);
            expect(productEvents.track).not.toHaveBeenCalledWith(
                "subscription_step_repriced",
                expect.anything(),
                expect.anything()
            );
            return outcome;
        });

        await sync(s);

        expect(productEvents.track).toHaveBeenCalledWith(
            "subscription_step_repriced",
            REFEREE,
            { recipient_type: "referee", step: 2, delta: 1 }
        );
    });

    it("emits nothing for a transaction that did not commit", async () => {
        vi.mocked(productEvents.track).mockClear();
        vi.mocked(db.transaction).mockImplementationOnce(async (fn) => {
            await fn({} as never);
            throw new Error("commit failed");
        });

        await expect(sync(rearm())).rejects.toThrow("commit failed");

        expect(productEvents.track).not.toHaveBeenCalledWith(
            "subscription_plan_rearmed",
            expect.anything(),
            expect.anything()
        );
    });
});

describe("syncPlan: locking order", () => {
    it("takes the plans in campaign order, whatever order the rows come in", async () => {
        const plan = (campaign: string, anchor: string) =>
            row(2, {
                id: `${campaign}-row`,
                campaignRuleId: campaign,
                interactionLogId: anchor,
            });
        const s = setup({
            rows: [
                plan("campaign-b", ANCHOR),
                plan("campaign-a", "checkout-2"),
            ],
            cycles: [cycle(ANCHOR, 0), cycle("checkout-2", 5)],
        });

        await sync(s);

        expect(
            s.assetLogs.extendHeldExpiry.mock.calls.map((call) => call[1])
        ).toEqual([["campaign-a-row"], ["campaign-b-row"]]);
    });
});
