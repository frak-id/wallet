import { describe, expect, it, vi } from "vitest";
import {
    PostHogPersonLinker,
    planMergePersonLinks,
} from "./PostHogPersonLinker";

vi.mock("@backend-infrastructure", () => ({
    log: { warn: vi.fn() },
}));

function makeLinker() {
    const events: string[] = [];
    const posthog = {
        alias: vi.fn((m: { alias: string }) => events.push(`alias:${m.alias}`)),
        capture: vi.fn((m: { event: string }) => events.push(m.event)),
        identify: vi.fn((m: { distinctId: string }) =>
            events.push(`identify:${m.distinctId}`)
        ),
    };
    return { linker: new PostHogPersonLinker(posthog), posthog, events };
}

describe("planMergePersonLinks", () => {
    it("links nothing when no group of the merge has a wallet", () => {
        expect(
            planMergePersonLinks({
                anchorGroupId: "a",
                groupIds: ["a", "b"],
                walletGroupIds: new Set(),
                fingerprints: [
                    { groupId: "a", clientId: "fp-a" },
                    { groupId: "b", clientId: "fp-b" },
                ],
            })
        ).toEqual({ aliases: [], merges: [] });
    });

    it("aliases the fingerprints joining a wallet anchor", () => {
        expect(
            planMergePersonLinks({
                anchorGroupId: "wallet-group",
                groupIds: ["wallet-group", "fp-group"],
                walletGroupIds: new Set(["wallet-group"]),
                fingerprints: [
                    { groupId: "wallet-group", clientId: "fp-known" },
                    { groupId: "fp-group", clientId: "fp-new" },
                ],
            })
        ).toEqual({
            aliases: [{ groupId: "wallet-group", clientId: "fp-new" }],
            merges: [],
        });
    });

    it("merges a wallet loser and aliases every fingerprint the anchor held without a wallet", () => {
        expect(
            planMergePersonLinks({
                anchorGroupId: "fp-group",
                groupIds: ["fp-group", "wallet-group"],
                walletGroupIds: new Set(["wallet-group"]),
                fingerprints: [
                    { groupId: "fp-group", clientId: "fp-1" },
                    { groupId: "fp-group", clientId: "fp-2" },
                    { groupId: "wallet-group", clientId: "fp-known" },
                ],
            })
        ).toEqual({
            aliases: [
                { groupId: "fp-group", clientId: "fp-1" },
                { groupId: "fp-group", clientId: "fp-2" },
            ],
            merges: [
                { anchorGroupId: "fp-group", mergedGroupId: "wallet-group" },
            ],
        });
    });

    it("only merges when both sides already had a wallet", () => {
        expect(
            planMergePersonLinks({
                anchorGroupId: "winner",
                groupIds: ["winner", "loser"],
                walletGroupIds: new Set(["winner", "loser"]),
                fingerprints: [
                    { groupId: "winner", clientId: "fp-w" },
                    { groupId: "loser", clientId: "fp-l" },
                ],
            })
        ).toEqual({
            aliases: [],
            merges: [{ anchorGroupId: "winner", mergedGroupId: "loser" }],
        });
    });
});

describe("PostHogPersonLinker.send", () => {
    it("sends $merge_dangerously and $create_alias on the anchor", () => {
        const { linker, posthog } = makeLinker();

        linker.send({
            aliases: [{ groupId: "a", clientId: "fp-1" }],
            merges: [{ anchorGroupId: "a", mergedGroupId: "b" }],
        });

        expect(posthog.capture).toHaveBeenCalledWith({
            distinctId: "a",
            event: "$merge_dangerously",
            properties: { alias: "b" },
        });
        expect(posthog.alias).toHaveBeenCalledWith({
            distinctId: "a",
            alias: "fp-1",
        });
    });

    it("identifies each aliasing anchor once, before its aliases", () => {
        const { linker, events } = makeLinker();

        linker.send({
            aliases: [
                { groupId: "a", clientId: "fp-1" },
                { groupId: "a", clientId: "fp-2" },
            ],
            merges: [{ anchorGroupId: "a", mergedGroupId: "b" }],
        });

        expect(events).toEqual([
            "$merge_dangerously",
            "identify:a",
            "alias:fp-1",
            "alias:fp-2",
        ]);
    });

    it("identifies nothing when there is nothing to alias", () => {
        const { linker, posthog } = makeLinker();

        linker.send({
            aliases: [],
            merges: [{ anchorGroupId: "a", mergedGroupId: "b" }],
        });

        expect(posthog.identify).not.toHaveBeenCalled();
    });

    it("swallows a client failure", () => {
        const { linker, posthog } = makeLinker();
        posthog.alias.mockImplementation(() => {
            throw new Error("queue full");
        });

        expect(() =>
            linker.send({
                aliases: [{ groupId: "a", clientId: "fp-1" }],
                merges: [],
            })
        ).not.toThrow();
    });

    it("is a no-op without a PostHog client", () => {
        expect(() =>
            new PostHogPersonLinker(null).send({
                aliases: [{ groupId: "a", clientId: "fp-1" }],
                merges: [{ anchorGroupId: "a", mergedGroupId: "b" }],
            })
        ).not.toThrow();
    });
});
