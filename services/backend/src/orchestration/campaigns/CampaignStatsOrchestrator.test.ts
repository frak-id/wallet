import { beforeEach, describe, expect, it, vi } from "vitest";
import { CampaignStatsOrchestrator } from "./CampaignStatsOrchestrator";

const { unsafe } = vi.hoisted(() => ({ unsafe: vi.fn() }));

vi.mock("../../infrastructure/persistence/postgres", async () => {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = { unsafe, options: { parsers: {}, serializers: {} } };
    return { db: drizzle({ client: client as never }) };
});

const UNEARNED =
    '("asset_logs"."plan_step" IS NOT NULL AND "asset_logs"."held_at" IS NOT NULL AND "asset_logs"."released_at" IS NULL)';

const statements = () =>
    unsafe.mock.calls.map((call) => (call[0] as string).replace(/\s+/g, " "));
const statementWith = (fragment: string) =>
    statements().find((text) => text.includes(fragment)) ?? "";

function answer(rows: unknown[][]) {
    return Object.assign([...rows], { values: async () => rows });
}

function mockDatabase({ subscription }: { subscription: boolean }) {
    unsafe.mockImplementation((text: string) => {
        if (text.includes('select "rule" from "campaign_rules"')) {
            return answer([[subscription ? { subscription: {} } : {}]]);
        }
        if (text.includes('select "id" from "campaign_rules"')) {
            return answer([["campaign-1"]]);
        }
        if (text.includes('MAX("identity_nodes"')) {
            return answer([["group-1", "0xabc", "5"]]);
        }
        return answer([]);
    });
}

describe("CampaignStatsOrchestrator", () => {
    const orchestrator = new CampaignStatsOrchestrator({
        getTokenPrice: vi.fn(),
    } as never);

    beforeEach(() => {
        unsafe.mockReset();
    });

    it("sums the revenue of an ambassador once per basket, whatever the reward rows", async () => {
        mockDatabase({ subscription: true });

        await orchestrator.getDetailsForCampaign("merchant-1", "campaign-1");

        const sql = statementWith("distinct_ambassador_purchases");
        expect(sql).toContain(
            'from (select distinct "asset_logs"."identity_group_id", "asset_logs"."interaction_log_id", ("interaction_logs"."payload"->>\'amount\')::NUMERIC as "amount"'
        );
        expect(sql).toContain(
            'group by "distinct_ambassador_purchases"."identity_group_id"'
        );
    });

    it("sums the list rewards without cancelled rows nor reserved plan steps", async () => {
        mockDatabase({ subscription: false });

        await orchestrator.getStatsForMerchant("merchant-1");

        const sql = statementWith('COALESCE(sum("asset_logs"."amount")');
        expect(sql).toContain('"asset_logs"."cancelled_at" is null');
        expect(sql).toContain(`NOT ${UNEARNED}`);
    });

    it("leaves reserved plan steps out of the spend and the earnings of a campaign", async () => {
        mockDatabase({ subscription: false });

        await orchestrator.getDetailsForCampaign("merchant-1", "campaign-1");

        expect(
            statementWith('COUNT(DISTINCT "interaction_logs"."id")')
        ).toContain(`NOT ${UNEARNED}`);
        expect(statementWith('MAX("identity_nodes"')).toContain(
            `NOT ${UNEARNED}`
        );
    });

    it("sets the renewals of a subscription campaign against its spend", async () => {
        mockDatabase({ subscription: true });

        await orchestrator.getDetailsForCampaign("merchant-1", "campaign-1");

        const sql = statementWith("plan_renewals");
        expect(sql).toContain(
            "\"interaction_logs\".\"payload\"->'subscription'->>'kind' = 'renewal'"
        );
        expect(sql).toContain(
            "\"interaction_logs\".\"payload\"->'subscription'->>'counted' = 'true'"
        );
        expect(sql).toContain('"interaction_logs"."cancelled_at" is null');
    });

    it("counts a renewal only while the campaign's plan is live", async () => {
        mockDatabase({ subscription: true });

        await orchestrator.getDetailsForCampaign("merchant-1", "campaign-1");

        const sql = statementWith("plan_renewals");
        expect(sql).toContain(
            'MAX("asset_logs"."expires_at"), \'infinity\'::timestamp)'
        );
        expect(sql).toContain(
            '"interaction_logs"."created_at" <= "live_until"'
        );
        expect(sql).toContain('"asset_logs"."campaign_rule_id" = $1');
        expect(sql).toContain('group by "plan_checkout"."id"');
    });

    it("looks for no renewals on a campaign that is not a plan", async () => {
        mockDatabase({ subscription: false });

        await orchestrator.getDetailsForCampaign("merchant-1", "campaign-1");

        expect(statementWith("plan_renewals")).toBe("");
        expect(statementWith('plan_step" is not null)')).toBe("");
    });

    it("reserves only the steps not earned yet and counts the earned ones as paid", async () => {
        mockDatabase({ subscription: true });

        await orchestrator.getDetailsForCampaign("merchant-1", "campaign-1");

        const sql = statementWith("COUNT(DISTINCT (");
        expect(sql).toContain(
            `FILTER (WHERE "status" IN ('pending', 'bank_depleted') AND ${UNEARNED})`
        );
        expect(sql).toContain(
            `FILTER (WHERE "status" IN ('pending', 'processing', 'bank_depleted', 'settled') AND NOT ${UNEARNED})`
        );
    });
});
