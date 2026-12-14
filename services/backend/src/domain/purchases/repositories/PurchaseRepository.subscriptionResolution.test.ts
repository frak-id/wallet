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
            25,
            { above: 50, perWebhook: 10 }
        );

        const [query] = captured;
        expect(query?.sql).toContain(
            'row_number() over (partition by "webhook_id" order by "created_at")'
        );
        expect(query?.params).toContain(25);
        expect(query?.params).toContain(50);
    });

    it("leaves out an order held on a currency mismatch until its reason is cleared", async () => {
        await new PurchaseRepository().findDueSubscriptionResolutions(
            new Date("2026-11-26T12:00:00Z"),
            50,
            25,
            { above: 50, perWebhook: 10 }
        );

        const [query] = captured;
        expect(query?.sql).toContain(
            `coalesce("purchases"."subscription"->>'reason', '') <> 'currency_mismatch'`
        );
    });

    it.each([
        [
            "defers",
            (repository: PurchaseRepository) =>
                repository.deferDueSubscriptions(7, {
                    now: new Date("2026-11-26T12:00:00Z"),
                    until: new Date("2026-11-26T12:15:00Z"),
                    createdAfter: new Date("2026-11-19T12:00:00Z"),
                }),
        ],
        [
            "drops",
            (repository: PurchaseRepository) =>
                repository.dropUnclaimedSubscriptions(
                    new Date("2026-11-25T12:00:00Z")
                ),
        ],
        [
            "looks for unclaimed orders among",
            (repository: PurchaseRepository) =>
                repository.findWebhookIdsWithUnclaimedSubscriptions(
                    new Date("2026-11-25T12:00:00Z")
                ),
        ],
    ])("never %s an order held on a currency mismatch", async (_case, call) => {
        await call(new PurchaseRepository());

        const [query] = captured;
        expect(query?.sql).toContain("<> 'currency_mismatch'");
    });

    it("drains a webhook with a large due backlog in smaller slices", async () => {
        await new PurchaseRepository().findDueSubscriptionResolutions(
            new Date("2026-11-26T12:00:00Z"),
            50,
            25,
            { above: 50, perWebhook: 10 }
        );

        const [query] = captured;
        expect(query?.sql).toContain(
            'count(*) over (partition by "webhook_id")'
        );
        expect(query?.sql).toMatch(
            /"position" <= case when "due_count" > \$\d+::int then \$\d+::int else \$\d+::int end/
        );
        expect(query?.params).toEqual(expect.arrayContaining([50, 10, 25]));
    });

    it("never drains a backlog faster than the plain per-webhook cap", async () => {
        await new PurchaseRepository().findDueSubscriptionResolutions(
            new Date("2026-11-26T12:00:00Z"),
            4,
            2,
            { above: 50, perWebhook: 10 }
        );

        const [query] = captured;
        expect(query?.params).not.toContain(10);
    });

    it("pushes a webhook's due pending orders back in one write", async () => {
        await new PurchaseRepository().deferDueSubscriptions(7, {
            now: new Date("2026-11-26T12:00:00Z"),
            until: new Date("2026-11-26T12:15:00Z"),
            createdAfter: new Date("2026-11-19T12:00:00Z"),
        });

        const [query] = captured;
        expect(query?.sql).toContain(
            `"subscription" || jsonb_build_object('nextAttemptAt', $`
        );
        expect(query?.sql).toContain("'state' = 'pending'");
        expect(query?.sql).toContain("'nextAttemptAt', '') <=");
        expect(query?.sql).toContain(
            '"created_at" is null or "purchases"."created_at" >'
        );
        expect(query?.params).toEqual(
            expect.arrayContaining([
                7,
                "2026-11-26T12:15:00.000Z",
                "2026-11-26T12:00:00.000Z",
            ])
        );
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

    it("keeps the attempts and candidate of an order it drops, and records it as unclaimed", async () => {
        await new PurchaseRepository().dropUnclaimedSubscriptions(
            new Date("2026-11-25T12:00:00Z")
        );

        const [query] = captured;
        expect(query?.sql).toContain(
            `"subscription" || '{"state":"unresolved","nextAttemptAt":null,"reason":"unclaimed"}'::jsonb`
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

    it("drops only the unclaimed orders of the webhooks it is scoped to", async () => {
        const dropped =
            await new PurchaseRepository().dropUnclaimedSubscriptions(
                new Date("2026-11-19T12:00:00Z"),
                { only: [3, 4] }
            );

        expect(dropped).toEqual([]);
        const [query] = captured;
        expect(query?.sql).toContain('"webhook_id" in ($');
        expect(query?.params).toEqual(expect.arrayContaining([3, 4]));
    });

    it("drops the unclaimed orders of every webhook but the excluded ones", async () => {
        await new PurchaseRepository().dropUnclaimedSubscriptions(
            new Date("2026-11-25T12:00:00Z"),
            { except: [3] }
        );

        const [query] = captured;
        expect(query?.sql).toContain('"webhook_id" not in ($');
        expect(query?.params).toContain(3);
    });

    it("has nothing to drop for an empty scope", async () => {
        await expect(
            new PurchaseRepository().dropUnclaimedSubscriptions(new Date(), {
                only: [],
            })
        ).resolves.toEqual([]);

        expect(captured).toHaveLength(0);
    });

    it("finds the webhooks holding stale unclaimed orders", async () => {
        await new PurchaseRepository().findWebhookIdsWithUnclaimedSubscriptions(
            new Date("2026-11-25T12:00:00Z")
        );

        const [query] = captured;
        expect(query?.sql).toContain('select distinct "webhook_id"');
        expect(query?.sql).toContain("'state' = 'pending'");
    });

    it("makes a webhook's backed-off pending orders due again", async () => {
        await new PurchaseRepository().resetPendingBackoff(7);

        const [query] = captured;
        expect(query?.sql).toContain(
            `"subscription" || '{"nextAttemptAt":null}'::jsonb`
        );
        expect(query?.sql).toContain("'nextAttemptAt' is not null");
        expect(query?.params).toContain(7);
    });

    it("summarises the pending orders a resolution can still reward", async () => {
        const summary =
            await new PurchaseRepository().summarisePendingSubscriptions(7);

        expect(summary).toEqual({ count: 0, oldestAt: null });
        const [query] = captured;
        expect(query?.sql).toContain("count(*)");
        expect(query?.sql).toContain('min("created_at")');
        expect(query?.sql).toContain("'state' = 'pending'");
        expect(query?.sql).toContain("linked_order");
        expect(query?.params).toContain(7);
    });
});
