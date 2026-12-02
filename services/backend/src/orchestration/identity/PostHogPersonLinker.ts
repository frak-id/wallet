import { log } from "@backend-infrastructure";
import type { PostHog } from "posthog-node";

/**
 * PostHog person links an identity merge calls for. A group is a PostHog
 * person once it holds a wallet (clients identify as the SDK JWT's group); a
 * fingerprint's value is the SDK `clientId`, the SDK's personless `distinct_id`.
 */
export type PersonLinks = {
    aliases: { groupId: string; clientId: string }[];
    merges: { anchorGroupId: string; mergedGroupId: string }[];
};

export type PostHogPersonSink = Pick<PostHog, "alias" | "capture" | "identify">;

export function emptyPersonLinks(): PersonLinks {
    return { aliases: [], merges: [] };
}

/**
 * Links for merging `groupIds` (anchor included) into `anchorGroupId`, from
 * the pre-merge snapshot. A wallet group's person brings whatever it already
 * holds through `$merge_dangerously`; only wallet-less fingerprints are aliased.
 */
export function planMergePersonLinks(params: {
    anchorGroupId: string;
    groupIds: string[];
    walletGroupIds: ReadonlySet<string>;
    fingerprints: { groupId: string; clientId: string }[];
}): PersonLinks {
    const { anchorGroupId, groupIds, walletGroupIds, fingerprints } = params;
    if (!groupIds.some((id) => walletGroupIds.has(id))) {
        return emptyPersonLinks();
    }
    return {
        merges: groupIds
            .filter((id) => id !== anchorGroupId && walletGroupIds.has(id))
            .map((mergedGroupId) => ({ anchorGroupId, mergedGroupId })),
        aliases: fingerprints
            .filter(({ groupId }) => !walletGroupIds.has(groupId))
            .map(({ clientId }) => ({ groupId: anchorGroupId, clientId })),
    };
}

/** Mirrors identity merges to PostHog persons. Call only after the merge committed. */
export class PostHogPersonLinker {
    constructor(private readonly posthog: PostHogPersonSink | null) {}

    /** Never throws: a lost link costs analytics, not the identity flow. */
    send(links: PersonLinks): void {
        const { posthog } = this;
        if (!posthog) return;
        try {
            for (const { anchorGroupId, mergedGroupId } of links.merges) {
                posthog.capture({
                    distinctId: anchorGroupId,
                    event: "$merge_dangerously",
                    properties: { alias: mergedGroupId },
                });
            }
            // An anchor without a person would join the clientId's person, even one another user identified on that browser.
            for (const groupId of new Set(
                links.aliases.map((a) => a.groupId)
            )) {
                posthog.identify({ distinctId: groupId });
            }
            for (const { groupId, clientId } of links.aliases) {
                posthog.alias({ distinctId: groupId, alias: clientId });
            }
        } catch (err) {
            log.warn({ err }, "Failed to send PostHog person links");
        }
    }
}
