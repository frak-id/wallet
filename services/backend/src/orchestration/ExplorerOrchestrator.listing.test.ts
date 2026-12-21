import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";
import type { PricingRepository } from "../infrastructure/pricing/PricingRepository";
import { ExplorerOrchestrator } from "./ExplorerOrchestrator";
import type { PromotionOrchestrator } from "./promotion";

const { whereCalls } = vi.hoisted(() => ({
    whereCalls: [] as unknown[],
}));

vi.mock("../infrastructure/integrations/posthog/endpoints", () => ({
    queryExplorerCardViews: vi.fn(),
}));
vi.mock("../infrastructure/persistence/postgres", () => {
    const chain: Record<string, unknown> = {
        // biome-ignore lint/suspicious/noThenProperty: Promise-like query builder
        then: (resolve: (rows: unknown[]) => unknown) => resolve([]),
    };
    for (const step of [
        "select",
        "from",
        "innerJoin",
        "leftJoin",
        "groupBy",
        "orderBy",
        "limit",
        "offset",
    ]) {
        chain[step] = () => chain;
    }
    chain.where = (condition: unknown) => {
        whereCalls.push(condition);
        return chain;
    };
    return { db: chain };
});

describe("ExplorerOrchestrator.queryMerchants", () => {
    it("lists only merchants whose explorer is on and that Frak has not hidden", async () => {
        const orchestrator = new ExplorerOrchestrator(
            {} as PricingRepository,
            {} as PromotionOrchestrator,
            {} as never,
            {} as never
        );

        await orchestrator.queryMerchants({ limit: 20, offset: 0 });

        expect(whereCalls).toHaveLength(1);
        const { sql } = new PgDialect().sqlToQuery(whereCalls[0] as never);
        expect(sql).toContain('"explorer_enabled_at" is not null');
        expect(sql).toContain('"explorer_hidden_at" is null');
    });
});
