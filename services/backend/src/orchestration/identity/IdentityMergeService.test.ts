import { beforeEach, describe, expect, it, vi } from "vitest";
import { IdentityMergeService } from "./IdentityMergeService";
import { PostHogPersonLinker } from "./PostHogPersonLinker";

type NodeRow = {
    groupId: string;
    identityType: "wallet" | "anonymous_fingerprint";
    identityValue: string;
};

const state = vi.hoisted(() => ({
    nodes: [] as NodeRow[],
    events: [] as string[],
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
const trx = {
    select: (fields?: Record<string, unknown>) =>
        chain(fields && "identityType" in fields ? state.nodes : []),
    update: () => chain([]),
    insert: () => chain([]),
    delete: () => chain([]),
    query: { identityGroupsTable: { findFirst: async () => undefined } },
};

vi.mock("@backend-infrastructure", () => ({
    log: { info: vi.fn(), warn: vi.fn() },
    db: {
        transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => {
            const result = await run(trx);
            state.events.push("commit");
            return result;
        }),
    },
}));

vi.mock("./purchaseRequeue", () => ({
    findUnreferredPurchases: vi.fn(async () => []),
    requeueReferredPurchases: vi.fn(async () => 0),
}));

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

    it("merges the absorbed wallet group's person into the anchor", async () => {
        state.nodes = [
            {
                groupId: "winner",
                identityType: "wallet",
                identityValue: "0xaaa",
            },
            {
                groupId: "loser",
                identityType: "wallet",
                identityValue: "0xbbb",
            },
            {
                groupId: "loser",
                identityType: "anonymous_fingerprint",
                identityValue: "client-2",
            },
        ];
        const { service, posthog } = makeService();

        await service.mergeGroups({
            anchorGroupId: "winner",
            mergingGroupIds: ["loser"],
        });

        expect(posthog.capture).toHaveBeenCalledWith({
            distinctId: "winner",
            event: "$merge_dangerously",
            properties: { alias: "loser" },
        });
        expect(posthog.alias).not.toHaveBeenCalled();
    });

    it("sends nothing when no merged group has a wallet", async () => {
        state.nodes = [
            {
                groupId: "a",
                identityType: "anonymous_fingerprint",
                identityValue: "client-a",
            },
            {
                groupId: "b",
                identityType: "anonymous_fingerprint",
                identityValue: "client-b",
            },
        ];
        const { service, posthog } = makeService();

        const result = await service.mergeGroups({
            anchorGroupId: "a",
            mergingGroupIds: ["b"],
        });

        expect(result.personLinks).toEqual({ aliases: [], merges: [] });
        expect(posthog.alias).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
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
            tx: trx as never,
        });

        expect(posthog.alias).not.toHaveBeenCalled();

        service.sendPersonLinks(result.personLinks);
        expect(posthog.alias).toHaveBeenCalledWith({
            distinctId: "wallet-group",
            alias: "client-1",
        });
    });
});
