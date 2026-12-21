import { getClientIdAsync } from "../config/clientId";
import { getWalletUrl } from "../config/environment";
import { sdkConfigStore } from "../config/sdkConfigStore";
import type { InteractionTypeKey } from "../constants/interactionTypes";
import { compactUuid } from "../identity/compactId";
import { signProof } from "../identity/sign";
import { parseInteractionTypeKey } from "../rewards/interactionKey";
import { parseRewardKind } from "../rewards/rewardKind";
import type { RewardKind } from "../types";

/**
 * Build the wallet install URL (`/i`) for a merchant, carrying this page's own
 * credential so the install is attributed back to it. UUIDs travel as 22-char
 * compact ids; the proof rides in the fragment (`#p=`), never the query. `a=` is
 * dropped only when a proof is attached (the wallet hashes the id from its public
 * key); a proofless link keeps it, since the Play Store referrer is built from it.
 *
 * @param params.merchantId - Merchant to attribute the install to; defaults to `sdkConfigStore.resolveMerchantId()`
 * @param params.checkoutToken - Order token; the mint accepts it without a proof
 * @param params.rewardKind - Reward kind the calling surface advertised, so the install page shows the same reward
 * @param params.targetInteraction - Interaction the calling surface picked its reward for, for the same reason
 * @returns The install URL, or `undefined` when no merchant id resolves
 */
export async function getInstallUrl({
    merchantId: explicitMerchantId,
    checkoutToken,
    rewardKind,
    targetInteraction,
}: {
    merchantId?: string;
    checkoutToken?: string;
    rewardKind?: RewardKind;
    targetInteraction?: InteractionTypeKey;
} = {}): Promise<string | undefined> {
    const merchantId =
        explicitMerchantId ?? (await sdkConfigStore.resolveMerchantId());
    if (!merchantId) return undefined;

    const walletUrl = getWalletUrl();
    const merchantParam = encodeURIComponent(
        compactUuid(merchantId) ?? merchantId
    );
    const tokenParam = checkoutToken
        ? `&checkoutToken=${encodeURIComponent(checkoutToken)}`
        : "";
    const kind = parseRewardKind(rewardKind);
    const kindParam = kind ? `&rewardKind=${encodeURIComponent(kind)}` : "";
    const interaction = parseInteractionTypeKey(targetInteraction);
    const interactionParam = interaction
        ? `&interaction=${encodeURIComponent(interaction)}`
        : "";
    const base = `${walletUrl}/i?m=${merchantParam}${kindParam}${interactionParam}`;

    const anonymousId = await getClientIdAsync().catch(() => undefined);
    if (!anonymousId) return `${base}${tokenParam}`;

    // Signed bytes use the canonical hyphenated ids, never the compact URL form.
    const proof = await signProof({
        op: "frak-install-v1",
        merchantId,
        anonymousId,
    });
    if (proof) return `${base}${tokenParam}#p=${encodeURIComponent(proof)}`;

    const anonymousParam = encodeURIComponent(
        compactUuid(anonymousId) ?? anonymousId
    );
    return `${base}&a=${anonymousParam}${tokenParam}`;
}
