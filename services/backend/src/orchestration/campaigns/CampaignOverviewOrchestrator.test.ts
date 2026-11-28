import { beforeEach, describe, expect, it, vi } from "vitest";

const { unsafe } = vi.hoisted(() => ({ unsafe: vi.fn() }));

vi.mock("../../infrastructure/persistence/postgres", async () => {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = { unsafe, options: { parsers: {}, serializers: {} } };
    return { db: drizzle({ client: client as never }) };
});
vi.mock("../../infrastructure/integrations/openpanel", () => ({}));

import { CampaignOverviewOrchestrator } from "./CampaignOverviewOrchestrator";

const UNEARNED =
    '("asset_logs"."plan_step" IS NOT NULL AND "asset_logs"."held_at" IS NOT NULL AND "asset_logs"."released_at" IS NULL)';

const statementWith = (fragment: string) =>
    unsafe.mock.calls
        .map((call) => (call[0] as string).replace(/\s+/g, " "))
        .find((text) => text.includes(fragment)) ?? "";

function answer(rows: unknown[][]) {
    return Object.assign([...rows], { values: async () => rows });
}

describe("CampaignOverviewOrchestrator.getSummary", () => {
    beforeEach(() => {
        unsafe.mockReset();
        unsafe.mockImplementation((text: string) =>
            text.includes('"expires_at" from "campaign_rules"')
                ? answer([["campaign-1", "Plan", "active", null]])
                : answer([])
        );
    });

    async function summary() {
        await new CampaignOverviewOrchestrator({
            getTokenPrice: vi.fn(),
        } as never).getSummary("merchant-1", {
            from: "2026-01-01",
            to: "2026-02-01",
        } as never);
    }

    it("counts a plan once in the top campaigns", async () => {
        await summary();

        expect(statementWith('"campaign_rule_id", COUNT(*)')).toContain(
            '("asset_logs"."plan_step" IS NULL OR "asset_logs"."plan_step" = 1)'
        );
    });

    it("leaves reserved plan steps out of the rewards of the period", async () => {
        await summary();

        expect(statementWith("COALESCE(SUM(0) FILTER")).toContain(
            `NOT ${UNEARNED}`
        );
    });
});
