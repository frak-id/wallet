import type { PgTx } from "@backend-infrastructure";
import { eventEmitter } from "@backend-infrastructure";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { purchasesTable } from "../../domain/purchases/db/schema";
import {
    assetLogsTable,
    interactionLogsTable,
} from "../../domain/rewards/db/schema";
import { IdentityMergeService } from "./IdentityMergeService";
import { PostHogPersonLinker } from "./PostHogPersonLinker";
import { reopenPlanCheckouts } from "./planCheckouts";

type NodeRow = {
    groupId: string;
    identityType: "wallet" | "anonymous_fingerprint";
    identityValue: string;
};

const state = vi.hoisted(() => ({
    nodes: [] as NodeRow[],
    events: [] as string[],
}));

const { runTransaction } = vi.hoisted(() => ({
    runTransaction: vi.fn(),
}));

/** A query builder whose every chained call resolves to `rows`. */
function chain(rows: unknown[]): unknown {
    const builder: unknown = new Proxy(() => undefined, {
        get: (_target, prop) =>
            prop === "then"
                ? (resolve: (value: unknown) => void) => resolve(rows)
                : () => builder,
    });
    return builder;
}

/** Only the node snapshot selects `identityType`; every other read is empty. */
const snapshotTrx = {
    select: (fields?: Record<string, unknown>) =>
        chain(fields && "identityType" in fields ? state.nodes : []),
    update: () => chain([]),
    insert: () => chain([]),
    delete: () => chain([]),
    query: { identityGroupsTable: { findFirst: async () => undefined } },
};

vi.mock("@backend-infrastructure", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    eventEmitter: { emit: vi.fn() },
    db: { transaction: runTransaction },
}));

vi.mock("./purchaseRequeue", () => ({
    findUnreferredPurchases: vi.fn(async () => []),
    requeueReferredPurchases: vi.fn(async () => 0),
}));

vi.mock("./planCheckouts", () => ({ reopenPlanCheckouts: vi.fn() }));

function makeService() {
    const posthog = {
        alias: vi.fn(() => state.events.push("alias")),
        capture: vi.fn(() => state.events.push("capture")),
        identify: vi.fn(() => state.events.push("identify")),
    };
    const identityRepository = {
        reconcileGroupEmails: vi.fn(),
        getWalletForGroup: vi.fn(),
    };
    const service = new IdentityMergeService(
        { clearChainCache: vi.fn() } as never,
        identityRepository as never,
        { invalidateCachesById: vi.fn() } as never,
        new PostHogPersonLinker(posthog)
    );
    return { service, posthog };
}

describe("IdentityMergeService.mergeGroups — PostHog person links", () => {
    beforeEach(() => {
        state.nodes = [];
        state.events = [];
        runTransaction.mockImplementation(
            async (run: (tx: unknown) => Promise<unknown>) => {
                const result = await run(snapshotTrx);
                state.events.push("commit");
                return result;
            }
        );
    });

    it("aliases the login fingerprint to the wallet group after its own commit", async () => {
        state.nodes = [
            {
                groupId: "wallet-group",
                identityType: "wallet",
                identityValue: "0xabc",
            },
            {
                groupId: "fp-group",
                identityType: "anonymous_fingerprint",
                identityValue: "client-1",
            },
        ];
        const { service, posthog } = makeService();

        await service.mergeGroups({
            anchorGroupId: "wallet-group",
            mergingGroupIds: ["fp-group"],
        });

        expect(posthog.alias).toHaveBeenCalledWith({
            distinctId: "wallet-group",
            alias: "client-1",
        });
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(state.events).toEqual(["commit", "identify", "alias"]);
    });

    it("leaves the send to a caller that owns the transaction", async () => {
        state.nodes = [
            {
                groupId: "wallet-group",
                identityType: "wallet",
                identityValue: "0xabc",
            },
            {
                groupId: "fp-group",
                identityType: "anonymous_fingerprint",
                identityValue: "client-1",
            },
        ];
        const { service, posthog } = makeService();

        const result = await service.mergeGroups({
            anchorGroupId: "wallet-group",
            mergingGroupIds: ["fp-group"],
            tx: snapshotTrx as never,
        });

        expect(posthog.alias).not.toHaveBeenCalled();

        service.sendPersonLinks(result.personLinks);
        expect(posthog.alias).toHaveBeenCalledWith({
            distinctId: "wallet-group",
            alias: "client-1",
        });
    });
});

const ANCHOR = "anchor-group";
const LOSER = "loser-group";

type RecordedUpdate = {
    table: unknown;
    values: unknown;
    condition: SQL | undefined;
};

/** Every query is an empty chain, but updates are recorded and answer with `returned`. */
function fakeTrx(returned: Map<unknown, { id: string }[]>) {
    const updates: RecordedUpdate[] = [];
    const emptyChain = (): object =>
        new Proxy(
            {},
            {
                get: (_target, prop) =>
                    prop === "then"
                        ? (resolve: (rows: unknown[]) => void) => resolve([])
                        : emptyChain,
            }
        );
    const trx = {
        select: emptyChain,
        delete: emptyChain,
        insert: emptyChain,
        query: { identityGroupsTable: { findFirst: async () => undefined } },
        update: (table: unknown) => {
            const entry: RecordedUpdate = {
                table,
                values: undefined,
                condition: undefined,
            };
            updates.push(entry);
            const rows = returned.get(table) ?? [];
            const builder = {
                set: (values: unknown) => {
                    entry.values = values;
                    return builder;
                },
                where: (condition: SQL) => {
                    entry.condition = condition;
                    return builder;
                },
                returning: async () => rows,
                // biome-ignore lint/suspicious/noThenProperty: a drizzle update is awaitable
                then: (resolve: (rows: unknown[]) => void) => resolve(rows),
            };
            return builder;
        },
    };
    return { trx: trx as unknown as PgTx, updates };
}

const updateOf = (updates: RecordedUpdate[], table: unknown) =>
    updates.find((update) => update.table === table);

const renderParams = (condition: SQL | undefined): unknown[] =>
    condition ? new PgDialect().sqlToQuery(condition).params : [];

describe("IdentityMergeService.mergeGroups — subscription plans", () => {
    beforeEach(() => {
        vi.mocked(eventEmitter.emit).mockClear();
        vi.mocked(reopenPlanCheckouts).mockReset();
        vi.mocked(reopenPlanCheckouts).mockResolvedValue(0);
    });

    it("moves the purchases, checkouts and plan rows of both recipient sides onto the anchor", async () => {
        const { trx, updates } = fakeTrx(new Map());
        const { service } = makeService();

        await service.mergeGroups({
            anchorGroupId: ANCHOR,
            mergingGroupIds: [LOSER],
            tx: trx,
        });

        for (const table of [
            purchasesTable,
            interactionLogsTable,
            assetLogsTable,
        ]) {
            const update = updateOf(updates, table);
            expect(update?.values).toMatchObject({ identityGroupId: ANCHOR });
            expect(renderParams(update?.condition)).toContain(LOSER);
        }
    });

    it("reopens the plan checkouts of the anchor once the checkouts moved", async () => {
        const { trx } = fakeTrx(
            new Map([[interactionLogsTable, [{ id: "i-1" }]]])
        );
        vi.mocked(reopenPlanCheckouts).mockResolvedValue(2);
        const { service } = makeService();

        const result = await service.mergeGroups({
            anchorGroupId: ANCHOR,
            mergingGroupIds: [LOSER],
            tx: trx,
        });

        expect(reopenPlanCheckouts).toHaveBeenCalledWith(trx, ANCHOR);
        expect(result.reopenedPlanCheckouts).toBe(2);
    });

    it("reopens nothing when no checkout moved", async () => {
        const { trx } = fakeTrx(new Map());
        const { service } = makeService();

        const result = await service.mergeGroups({
            anchorGroupId: ANCHOR,
            mergingGroupIds: [LOSER],
            tx: trx,
        });

        expect(reopenPlanCheckouts).not.toHaveBeenCalled();
        expect(result.reopenedPlanCheckouts).toBe(0);
    });

    it("wakes the reward cron after its own transaction committed", async () => {
        const { trx } = fakeTrx(
            new Map([[interactionLogsTable, [{ id: "i-1" }]]])
        );
        runTransaction.mockImplementation(async (fn: (t: PgTx) => unknown) =>
            fn(trx)
        );
        vi.mocked(reopenPlanCheckouts).mockResolvedValue(1);
        const { service } = makeService();

        await service.mergeGroups({
            anchorGroupId: ANCHOR,
            mergingGroupIds: [LOSER],
        });

        expect(eventEmitter.emit).toHaveBeenCalledWith("newInteraction");
    });

    it("leaves the wake-up to the caller when it owns the transaction", async () => {
        const { trx } = fakeTrx(
            new Map([[interactionLogsTable, [{ id: "i-1" }]]])
        );
        vi.mocked(reopenPlanCheckouts).mockResolvedValue(1);
        const { service } = makeService();

        await service.mergeGroups({
            anchorGroupId: ANCHOR,
            mergingGroupIds: [LOSER],
            tx: trx,
        });

        expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
});
