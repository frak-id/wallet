import type { PgTx } from "@backend-infrastructure";
import type { SQL } from "drizzle-orm";
import { PgDialect, QueryBuilder } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";
import { reopenPlanCheckouts } from "./planCheckouts";

function fakeTrx(reopened: { id: string }[]) {
    const queryBuilder = new QueryBuilder();
    const set = vi.fn();
    const where = vi.fn();
    const trx = {
        select: (...args: Parameters<typeof queryBuilder.select>) =>
            queryBuilder.select(...args),
        update: () => ({
            set: (values: object) => {
                set(values);
                return {
                    where: (condition: SQL) => {
                        where(condition);
                        return { returning: async () => reopened };
                    },
                };
            },
        }),
    };
    return { trx: trx as unknown as PgTx, set, where };
}

const render = (condition: SQL) =>
    new PgDialect().sqlToQuery(condition).sql.replaceAll('"', "");

describe("reopenPlanCheckouts", () => {
    it("clears processed_at and reports how many checkouts were reopened", async () => {
        const { trx, set } = fakeTrx([{ id: "a" }, { id: "b" }]);

        const count = await reopenPlanCheckouts(trx, "anchor");

        expect(count).toBe(2);
        expect(set).toHaveBeenCalledWith({ processedAt: null });
    });

    it("only reopens processed, uncancelled interactions of the group", async () => {
        const { trx, where } = fakeTrx([]);

        await reopenPlanCheckouts(trx, "anchor");

        const sql = render(where.mock.calls[0]?.[0]);
        expect(sql).toContain("interaction_logs.identity_group_id = $1");
        expect(sql).toContain("interaction_logs.processed_at is not null");
        expect(sql).toContain("interaction_logs.cancelled_at is null");
    });

    it("only reopens checkouts that anchor a plan row still alive or expired", async () => {
        const { trx, where } = fakeTrx([]);

        await reopenPlanCheckouts(trx, "anchor");

        const sql = render(where.mock.calls[0]?.[0]);
        expect(sql).toContain(
            "interaction_logs.id in (select interaction_log_id from asset_logs where (asset_logs.plan_step is not null and asset_logs.status in ($2, $3, $4, $5, $6))"
        );
    });
});
