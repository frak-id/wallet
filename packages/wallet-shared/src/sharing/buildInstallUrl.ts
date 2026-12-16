import type {
    Currency,
    InteractionTypeKey,
    RewardKind,
} from "@frak-labs/core-sdk";
import {
    parseInteractionTypeKey,
    parseRewardKind,
} from "@frak-labs/core-sdk/rewards";
import { PLAY_STORE_URL } from "../common/utils/storeUrls";

/**
 * Build the `/install` link, or `null` when no credential is available.
 *
 * `m`/`a`/`checkoutToken` stay search params — the install-code backend reads
 * them server-side. The `frak-install-v1` proof goes in the `#p=` fragment
 * instead, which no server, `Referer` header or analytics capture ever sees.
 */
export function buildInstallUrl({
    baseUrl = "",
    merchantId,
    clientId,
    checkoutToken,
    installProof,
    rewardKind,
    targetInteraction,
    currency,
    allowCredentialless = false,
}: {
    /** Omit for a same-origin link. */
    baseUrl?: string;
    merchantId: string;
    clientId?: string;
    /** Shopify credential, for a buyer whose surface holds an order and no client id. */
    checkoutToken?: string;
    installProof?: string;
    /** Kind of order behind the opening surface, so `/install` advertises the same reward. */
    rewardKind?: RewardKind;
    /** Interaction the opening surface picked its reward for, for the same reason. */
    targetInteraction?: InteractionTypeKey;
    /** Store currency of the opening surface; `/install` uses it only without a dashboard currency. */
    currency?: Currency;
    /**
     * Build a merchant-only link instead of returning `null`. The destination
     * then renders the store CTA with no code, which is the whole surface for
     * a page that holds no credential to mint one from.
     */
    allowCredentialless?: boolean;
}): string | null {
    if (!(clientId || checkoutToken || allowCredentialless)) return null;

    const params = [`m=${encodeURIComponent(merchantId)}`];
    if (clientId) params.push(`a=${encodeURIComponent(clientId)}`);
    if (checkoutToken) {
        params.push(`checkoutToken=${encodeURIComponent(checkoutToken)}`);
    }

    const kind = parseRewardKind(rewardKind);
    if (kind) params.push(`rewardKind=${encodeURIComponent(kind)}`);
    const interaction = parseInteractionTypeKey(targetInteraction);
    if (interaction) {
        params.push(`interaction=${encodeURIComponent(interaction)}`);
    }
    if (currency) params.push(`currency=${encodeURIComponent(currency)}`);

    const url = `${baseUrl}/install?${params.join("&")}`;
    return installProof ? `${url}#p=${encodeURIComponent(installProof)}` : url;
}

/**
 * Build the Play Store URL carrying the install attribution as its referrer.
 *
 * Every key is appended only when present, in a fixed order, so a binary
 * parsing the referrer with `URLSearchParams` silently ignores the extras.
 */
export function buildPlayStoreInstallUrl({
    merchantId,
    anonymousId,
    installProof,
    referralCode,
}: {
    merchantId?: string;
    anonymousId?: string;
    installProof?: string;
    referralCode?: string;
}): string {
    const referrer = [
        merchantId && `merchantId=${merchantId}`,
        anonymousId && `anonymousId=${anonymousId}`,
        installProof && `proof=${installProof}`,
        referralCode && `referralCode=${referralCode}`,
    ]
        .filter(Boolean)
        .join("&");
    return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(referrer)}`;
}
