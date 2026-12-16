import type {
    Currency,
    InteractionTypeKey,
    RewardKind,
} from "@frak-labs/core-sdk";
import {
    decodeProof,
    deriveClientIdFromHash,
    expandCompactUuid,
} from "@frak-labs/core-sdk/identity";
import {
    parseInteractionTypeKey,
    parseRewardKind,
} from "@frak-labs/core-sdk/rewards";
import { sha256 } from "@noble/hashes/sha2.js";
import {
    decodeHostEmbed,
    type HostEmbed,
} from "@/module/common/utils/hostEmbed";
import { parseCurrency } from "@/module/common/utils/parseCurrency";
import { parseReferralCode } from "@/module/common/utils/parseReferralCode";
import { sanitizeReturnScheme } from "@/module/common/utils/sanitizeReturnScheme";

export type InstallSearch = {
    m?: string;
    a?: string;
    /** Referral code carried by an `/install?ref=` link or QR. */
    ref?: string;
    /** Shopify credential forwarded from `/sharing`, when there is no `a`. */
    checkoutToken?: string;
    /** Kind of order behind the sharing surface, so the page advertises the same reward. */
    rewardKind?: RewardKind;
    /** Interaction that surface picked its reward for, for the same reason. */
    interaction?: InteractionTypeKey;
    /** Store currency forwarded from `/sharing`, used only when the merchant set none in the dashboard. */
    currency?: Currency;
    /** `frak-install-v1` proof, when a fragment could not carry it. See `resolveInstallProof`. */
    p?: string;
    /** `native` means a host embedded this page, so it draws no chrome of its own. */
    embed?: HostEmbed;
    /** Native host's result scheme. Present only when the SDK's web view loaded this page. */
    returnScheme?: string;
    /** The host's correlation token, echoed back with any result. */
    sid?: string;
    /**
     * `host` means the SDK writes the install code to the clipboard itself,
     * marked sensitive and — on iOS — expiring, so this page must not also
     * write it. Both writes land, and a plain one arriving last is what the
     * system previews.
     */
    clip?: "host";
};

/**
 * Decode the `/install` query string. Shared by the SPA route's
 * `validateSearch` and the standalone entrypoint, so a param can never be
 * accepted on one surface and rejected on the other.
 */
export function parseInstallSearch(
    search: Record<string, unknown>
): InstallSearch {
    return {
        m: parseInstallId(search.m),
        a: parseInstallId(search.a),
        ref: parseReferralCode(search.ref),
        checkoutToken:
            typeof search.checkoutToken === "string"
                ? search.checkoutToken
                : undefined,
        rewardKind: parseRewardKind(search.rewardKind),
        interaction: parseInteractionTypeKey(search.interaction),
        currency: parseCurrency(search.currency),
        p: typeof search.p === "string" ? search.p : undefined,
        embed: decodeHostEmbed(search.embed),
        // Sanitised: the page navigates to whatever scheme this carries; an
        // unvalidated value would turn a wallet-origin page into an arbitrary
        // scheme launcher.
        returnScheme: sanitizeReturnScheme(search.returnScheme),
        sid: typeof search.sid === "string" ? search.sid : undefined,
        // A closed set, like `embed`: anything unrecognised means no host owns
        // the clipboard, which is the safe reading — this page still writes.
        clip: search.clip === "host" ? "host" : undefined,
    };
}

/** A 22-char compact id becomes its canonical UUID; any other string passes through. */
function parseInstallId(value: unknown): string | undefined {
    if (typeof value !== "string") return undefined;
    return expandCompactUuid(value) ?? value;
}

/**
 * The anonymous id this install binds to: an explicit `a` wins, else the one
 * the proof's public key derives to. Never throws: a malformed proof means none.
 */
export function resolveInstallAnonymousId(
    anonymousId: string | undefined,
    proof: string | undefined
): string | undefined {
    if (anonymousId) return anonymousId;
    const envelope = proof ? decodeProof(proof) : null;
    return envelope ? deriveClientIdFromHash(sha256(envelope.pk)) : undefined;
}

/**
 * Parses the `frak-install-v1` proof from the URL fragment (`#p=...`), which is
 * never sent to a server, never logged, never in a `Referer`. Never throws: a
 * malformed or missing fragment means "no proof".
 */
export function parseInstallProofFragment(hash: string): string | undefined {
    const raw = hash.startsWith("#") ? hash.slice(1) : hash;
    if (!raw) return undefined;
    try {
        return new URLSearchParams(raw).get("p") ?? undefined;
    } catch {
        return undefined;
    }
}

/**
 * The install proof for this visit. The fragment wins, but it cannot survive an
 * in-app navigation and the Play referrer carries none, so those handoffs use
 * `?p=` instead.
 */
export function resolveInstallProof(
    hash: string,
    searchProof?: string
): string | undefined {
    return parseInstallProofFragment(hash) ?? searchProof;
}

/**
 * Builds the ensure action for the direct-link / Tauri processing path.
 * Exported for direct testing. A missing proof degrades silently, never blocks.
 */
export function buildInstallProcessingEnsureAction(params: {
    merchantId?: string;
    anonymousId?: string;
    proof?: string;
}):
    | {
          type: "ensure";
          merchantId: string;
          anonymousId: string;
          proof?: string;
      }
    | undefined {
    const { merchantId, anonymousId, proof } = params;
    if (!merchantId || !anonymousId) return undefined;
    return {
        type: "ensure",
        merchantId,
        anonymousId,
        ...(proof && { proof }),
    };
}
