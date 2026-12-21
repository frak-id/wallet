import { describe, expect, it, vi } from "vitest";
import { FRAK_MERCHANT_ID } from "../../domain/merchant/constants";
import type { PromotionSelect } from "../../domain/promotion";
import type { CreatePromotionInput } from "../schemas/promotionSchemas";
import { PromotionAdminOrchestrator } from "./PromotionAdminOrchestrator";

const NOW = new Date("2026-12-08T12:00:00Z");
const START = new Date("2026-12-10T00:00:00Z");
const END = new Date("2026-12-24T00:00:00Z");

const stored = (over: Partial<PromotionSelect> = {}): PromotionSelect => ({
    id: "promo-1",
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    merchantIds: null,
    startsAt: START,
    endsAt: END,
    budget: 1000,
    budgetUsed: 0,
    disabledAt: null,
    createdBy: "ops@frak.id",
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
});

const input = (
    over: Partial<CreatePromotionInput> = {}
): CreatePromotionInput => ({
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    merchantIds: null,
    startsAt: START,
    endsAt: END,
    budget: 1000,
    ...over,
});

function makeOrchestrator(opts: { promotion?: PromotionSelect | null } = {}) {
    const promotions = {
        findAll: vi.fn().mockResolvedValue([]),
        findById: vi.fn().mockResolvedValue(opts.promotion ?? stored()),
        create: vi.fn().mockResolvedValue(stored()),
        update: vi.fn().mockResolvedValue(stored()),
        setDisabled: vi.fn().mockResolvedValue(stored()),
    };
    const merchants = {
        findByIds: vi.fn(async (ids: string[]) =>
            ids
                .filter((id) => id !== "ghost")
                .map((id) => ({ id, name: id, domain: `${id}.com` }))
        ),
        findAll: vi.fn().mockResolvedValue([]),
    };
    const assetLogs = { sumByPromotion: vi.fn().mockResolvedValue([]) };
    const orchestrator = new PromotionAdminOrchestrator(
        promotions as never,
        merchants as never,
        assetLogs as never
    );
    return { orchestrator, promotions, merchants, assetLogs };
}

describe("PromotionAdminOrchestrator.create", () => {
    it("stores the promotion with its author", async () => {
        const { orchestrator, promotions } = makeOrchestrator();
        await orchestrator.create(input(), "ops@frak.id", NOW);
        expect(promotions.create).toHaveBeenCalledWith(
            expect.objectContaining({
                code: "CHRISTMAS_26",
                budget: 1000,
                createdBy: "ops@frak.id",
            })
        );
    });

    it.each([
        ["INVALID_WINDOW", input({ endsAt: START })],
        [
            "ALREADY_ENDED",
            input({
                startsAt: new Date("2026-12-01T00:00:00Z"),
                endsAt: new Date("2026-12-05T00:00:00Z"),
            }),
        ],
        ["INVALID_MERCHANT", input({ merchantIds: [FRAK_MERCHANT_ID] })],
        ["UNKNOWN_MERCHANT", input({ merchantIds: ["brand-1", "ghost"] })],
    ])("rejects %s", async (code, body) => {
        const { orchestrator, promotions } = makeOrchestrator();
        await expect(
            orchestrator.create(body, "ops", NOW)
        ).rejects.toMatchObject({ code });
        expect(promotions.create).not.toHaveBeenCalled();
    });

    it("reports a taken code", async () => {
        const { orchestrator, promotions } = makeOrchestrator();
        promotions.create.mockResolvedValue(null);
        await expect(
            orchestrator.create(input(), "ops", NOW)
        ).rejects.toMatchObject({ code: "PROMOTION_CODE_TAKEN" });
    });
});

describe("PromotionAdminOrchestrator.update", () => {
    it("refuses a budget below what was already spent", async () => {
        const { orchestrator, promotions } = makeOrchestrator({
            promotion: stored({ budgetUsed: 400 }),
        });
        await expect(
            orchestrator.update("promo-1", { budget: 300 })
        ).rejects.toMatchObject({ code: "BUDGET_BELOW_SPENT" });
        expect(promotions.update).not.toHaveBeenCalled();
    });

    it("checks the window against the stored dates", async () => {
        const { orchestrator } = makeOrchestrator();
        await expect(
            orchestrator.update("promo-1", { endsAt: START })
        ).rejects.toMatchObject({ code: "INVALID_WINDOW" });
    });

    it("reports a promotion that does not exist", async () => {
        const { orchestrator, promotions } = makeOrchestrator();
        promotions.findById.mockResolvedValue(null);
        await expect(
            orchestrator.update("promo-1", { name: "x" })
        ).rejects.toMatchObject({ code: "PROMOTION_NOT_FOUND" });
    });

    it("reports a budget overtaken between the read and the write", async () => {
        const { orchestrator, promotions } = makeOrchestrator();
        promotions.update.mockResolvedValue(null);
        await expect(
            orchestrator.update("promo-1", { budget: 10 })
        ).rejects.toMatchObject({ code: "BUDGET_BELOW_SPENT" });
    });
});

describe("PromotionAdminOrchestrator.list", () => {
    it("joins brands, spend and the live status", async () => {
        const { orchestrator, promotions, assetLogs } = makeOrchestrator();
        promotions.findAll.mockResolvedValue([
            stored({ merchantIds: ["brand-1"], budgetUsed: 12 }),
        ]);
        assetLogs.sumByPromotion.mockResolvedValue([
            { promotionId: "promo-1", rewards: 3, owed: 7, paid: 5, voided: 1 },
        ]);

        const [listed] = await orchestrator.list(
            new Date("2026-12-15T00:00:00Z")
        );

        expect(listed).toMatchObject({
            status: "live",
            budgetUsed: 12,
            merchants: [
                { id: "brand-1", name: "brand-1", domain: "brand-1.com" },
            ],
            spend: { rewards: 3, owed: 7, paid: 5, voided: 1 },
        });
    });
});

describe("PromotionAdminOrchestrator.merchantOptions", () => {
    it("lists explorer brands first, treats a hidden brand as unlisted, and never lists Frak itself", async () => {
        const { orchestrator, merchants } = makeOrchestrator();
        const listing = { explorerEnabledAt: NOW, explorerHiddenAt: null };
        merchants.findAll.mockResolvedValue([
            {
                id: "b",
                name: "Beta",
                domain: "b.com",
                explorerEnabledAt: null,
                explorerHiddenAt: null,
            },
            {
                id: "c",
                name: "Gamma",
                domain: "c.com",
                explorerEnabledAt: NOW,
                explorerHiddenAt: NOW,
            },
            {
                id: FRAK_MERCHANT_ID,
                name: "Frak",
                domain: "frak.id",
                ...listing,
            },
            { id: "a", name: "Alpha", domain: "a.com", ...listing },
        ]);

        const options = await orchestrator.merchantOptions();

        expect(options.map((o) => [o.id, o.explorer])).toEqual([
            ["a", true],
            ["b", false],
            ["c", false],
        ]);
    });
});
