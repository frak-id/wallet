import { beforeEach, describe, expect, it, vi } from "vitest";
import { purchasesTable } from "../db/schema";
import { PurchaseRepository } from "./PurchaseRepository";

type Captured = { sql: string; params: unknown[] };

const { database, captured } = vi.hoisted(() => ({
    database: { current: null as unknown },
    captured: [] as Captured[],
}));

vi.mock("@backend-infrastructure", async () => {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const db = drizzle.mock();
    database.current = db;
    return {
        log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        db,
    };
});

type Executable = {
    toSQL(): Captured;
    then(onfulfilled: (rows: unknown[]) => unknown): Promise<unknown>;
};

/** Every query the repository awaits is recorded and answered with no rows. */
function recordQueries() {
    const db = database.current as typeof import("@backend-infrastructure").db;
    const builders: Executable[] = [
        db.select().from(purchasesTable),
        db.update(purchasesTable).set({ updatedAt: new Date() }),
    ];
    for (const builder of builders) {
        vi.spyOn(Object.getPrototypeOf(builder), "then").mockImplementation(
            function (this: Executable, onfulfilled) {
                captured.push(this.toSQL());
                return Promise.resolve([]).then(onfulfilled);
            }
        );
    }
}

beforeEach(() => {
    captured.length = 0;
    vi.restoreAllMocks();
    recordQueries();
});

describe("PurchaseRepository subscription resolution queries", () => {
    it("caps the due orders per webhook in SQL, oldest first", async () => {
        await new PurchaseRepository().findDueSubscriptionResolutions(
            new Date("2026-11-26T12:00:00Z"),
            50,
            25
        );

        const [query] = captured;
        expect(query?.sql).toContain(
            'row_number() over (partition by "webhook_id" order by "created_at")'
        );
        expect(query?.sql).toContain('where "position" <= $2');
        expect(query?.params).toContain(25);
        expect(query?.params).toContain(50);
    });

    it("finds a counted charge among the other orders of the webhook", async () => {
        const counted = await new PurchaseRepository().hasCountedCharge({
            webhookId: 1,
            chargeId: "charge-1",
            excludePurchaseId: "purchase-1",
        });

        expect(counted).toBe(false);
        const [query] = captured;
        expect(query?.sql).toContain('"purchases"."id" <>');
        expect(query?.sql).toContain("'chargeIds' @>");
        expect(query?.params).toContain('["charge-1"]');
        expect(query?.params).toContain("purchase-1");
    });

    it("keeps the attempts and candidate of an order it drops", async () => {
        await new PurchaseRepository().dropUnclaimedSubscriptions(
            new Date("2026-11-25T12:00:00Z")
        );

        const [query] = captured;
        expect(query?.sql).toContain(
            `"subscription" || '{"state":"unresolved","nextAttemptAt":null}'::jsonb`
        );
    });

    it("reads at most a bounded number of a customer's linked orders", async () => {
        await new PurchaseRepository().findLinkedSubscriptionOrders({
            webhookId: 1,
            externalCustomerId: "customer-1",
        });

        const [query] = captured;
        expect(query?.sql).toContain("limit");
        expect(query?.params).toContain(100);
    });
});
