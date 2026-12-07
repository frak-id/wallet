import { beforeEach, describe, expect, it, vi } from "vitest";
import { InteractionLogRepository } from "./InteractionLogRepository";

const { unsafe } = vi.hoisted(() => ({ unsafe: vi.fn() }));

vi.mock("../../../infrastructure/persistence/postgres", async () => {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = { unsafe, options: { parsers: {}, serializers: {} } };
    return { db: drizzle({ client: client as never }) };
});

const flat = (sql: string) => sql.replace(/\s+/g, " ");
const lastSql = () => flat(unsafe.mock.calls.at(-1)?.[0] as string);

const resolved = (kind: "checkout" | "renewal") => ({
    state: "resolved",
    kind,
    cyclesCovered: 1,
    merchandiseAmount: 27,
    counted: true,
    providerSubscriptionIds: ["sub-1"],
});

describe("InteractionLogRepository", () => {
    const repository = new InteractionLogRepository();

    beforeEach(() => {
        unsafe.mockReset();
        unsafe.mockReturnValue({ values: async () => [] });
    });

    it("leaves interactions still waiting on a subscription answer out of the reward cron", async () => {
        await repository.findUnprocessedForRewards({ limit: 100 });

        expect(lastSql()).toContain(
            `"interaction_logs"."payload"->'subscription'->>'state' is distinct from 'pending'`
        );
        expect(lastSql()).toContain(
            '"interaction_logs"."processed_at" is null'
        );
    });

    it("orders the counted cycles by interaction creation, so a renewal backdated to its order keeps its paid date", async () => {
        const orderDate = "2026-11-23 10:00:00";
        unsafe.mockReturnValue({
            values: async () => [
                [
                    "checkout-1",
                    "2026-11-20 10:00:00",
                    resolved("checkout"),
                    "EUR",
                ],
                ["renewal-1", orderDate, resolved("renewal"), "EUR"],
            ],
        });

        const cycles = await repository.findCountedCycles(
            "merchant-1",
            "group-1"
        );

        expect(lastSql()).toContain('order by "interaction_logs"."created_at"');
        expect(cycles.map((cycle) => cycle.interactionLogId)).toEqual([
            "checkout-1",
            "renewal-1",
        ]);
        expect(cycles[1]?.paidAt).toEqual(new Date(`${orderDate}+0000`));
    });

    it("closes an interaction only while it is unprocessed and still in the group", async () => {
        unsafe.mockReturnValue({ values: async () => [["interaction-1"]] });

        const closed = await repository.markProcessedForGroup(
            "interaction-1",
            "group-1"
        );

        expect(closed).toBe(true);
        expect(lastSql()).toContain('"identity_group_id" = $');
        expect(lastSql()).toContain('"processed_at" is null');
    });

    it("reports an interaction a merge moved to another group as not closed", async () => {
        const closed = await repository.markProcessedForGroup(
            "interaction-1",
            "group-1"
        );

        expect(closed).toBe(false);
    });

    it("clears processed_at to reopen an interaction", async () => {
        await repository.reopen("interaction-1");

        expect(lastSql()).toContain('set "processed_at" = $1');
        expect(unsafe.mock.calls.at(-1)?.[1]).toEqual([null, "interaction-1"]);
    });

    it("reopens only processed, uncancelled checkouts of the group and reports how many", async () => {
        unsafe.mockReturnValue({ values: async () => [["a"], ["b"]] });

        const count = await repository.reopenPlanCheckouts("anchor");

        expect(count).toBe(2);
        expect(lastSql()).toContain(
            '"interaction_logs"."identity_group_id" = $'
        );
        expect(lastSql()).toContain(
            '"interaction_logs"."processed_at" is not null'
        );
        expect(lastSql()).toContain(
            '"interaction_logs"."cancelled_at" is null'
        );
    });

    it("reopens only checkouts that anchor a plan row still alive or expired", async () => {
        await repository.reopenPlanCheckouts("anchor");

        expect(lastSql()).toContain(
            '"interaction_logs"."id" in (select "interaction_log_id" from "asset_logs" where ("asset_logs"."plan_step" is not null and "asset_logs"."status" in ($'
        );
    });
});
