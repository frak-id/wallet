import { describe, expect, it, vi } from "vitest";
import { firstQuery } from "../../../test/mock/queryLog";
import {
    findUnreferredPurchases,
    PURCHASE_REQUEUE_WINDOW_MS,
    requeueReferredPurchases,
} from "./purchaseRequeue";

const { queries } = vi.hoisted(() => ({
    queries: [] as { sql: string; params: unknown[] }[],
}));

vi.mock("@backend-infrastructure", async () =>
    (await import("../../../test/mock/queryLog")).infrastructureWithQueryLog(
        queries
    )
);

const { db } = await import("@backend-infrastructure");

const NOW = new Date("2026-11-30T12:00:00Z");
const REFERRER_LINK = `select 1 from "referral_links" where ("referral_links"."referee_identity_group_id" = "interaction_logs"."identity_group_id" and "referral_links"."removed_at" is null and ("referral_links"."scope" = $`;
const REFERRED_BEFORE_PURCHASE = `"referral_links"."merchant_id" = "interaction_logs"."merchant_id") and "referral_links"."created_at" <= "interaction_logs"."created_at")`;

describe("findUnreferredPurchases", () => {
    it("selects processed, unrewarded purchases of the window that had no referrer on their own group", async () => {
        const { sql, params } = await firstQuery(queries, () =>
            findUnreferredPurchases(db, ["g1", "g2"], NOW)
        );

        expect(sql).toContain(
            `"interaction_logs"."identity_group_id" in ($1, $2)`
        );
        expect(sql).toContain(`"interaction_logs"."processed_at" is not null`);
        expect(sql).toContain(`"interaction_logs"."cancelled_at" is null`);
        expect(sql).toContain(
            `not exists (select 1 from "asset_logs" where "asset_logs"."interaction_log_id" = "interaction_logs"."id")`
        );
        expect(sql).toContain(`not exists (${REFERRER_LINK}`);
        expect(sql).toContain(REFERRED_BEFORE_PURCHASE);
        expect(params).toEqual([
            "g1",
            "g2",
            "purchase",
            new Date(NOW.getTime() - PURCHASE_REQUEUE_WINDOW_MS).toISOString(),
            "cross_merchant",
        ]);
    });
});

describe("requeueReferredPurchases", () => {
    it("clears processed_at only where a referral now predates the purchase", async () => {
        const { sql, params } = await firstQuery(queries, () =>
            requeueReferredPurchases(db, ["i1"])
        );

        expect(sql).toMatch(
            /^update "interaction_logs" set "processed_at" = \$1 where/
        );
        expect(sql).toContain(`"interaction_logs"."cancelled_at" is null`);
        expect(sql).toContain(`exists (${REFERRER_LINK}`);
        expect(sql).toContain(REFERRED_BEFORE_PURCHASE);
        expect(params).toEqual([null, "i1", "cross_merchant"]);
    });

    it("sends nothing without candidates", async () => {
        queries.length = 0;
        await expect(requeueReferredPurchases(db, [])).resolves.toBe(0);
        expect(queries).toHaveLength(0);
    });
});
