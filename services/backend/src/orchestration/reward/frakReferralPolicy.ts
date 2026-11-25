import type { CalculatedReward, RewardsFilter } from "../../domain/campaign";
import type { AssetLogRecipientType } from "../../domain/rewards/schemas";

export type PolicyReward = Omit<CalculatedReward, "recipient"> & {
    recipient: AssetLogRecipientType;
};

type FrakShareFilterParams = {
    frakIdentityGroupId: string;
    isBonusPayable: () => Promise<boolean>;
};

/**
 * Frak never keeps a reward. Built once per interaction, the filter keeps the
 * first direct Frak share across campaigns when the welcome bonus is payable,
 * and drops every other Frak share, a plan step's included. `isBonusPayable`
 * runs at most once, and only when a campaign yields a direct Frak share.
 */
export function createFrakShareFilter({
    frakIdentityGroupId,
    isBonusPayable,
}: FrakShareFilterParams): RewardsFilter {
    let firstShareSeen = false;
    return async (rewards) => {
        const kept: CalculatedReward[] = [];
        for (const reward of rewards) {
            if (reward.recipientIdentityGroupId !== frakIdentityGroupId) {
                kept.push(reward);
            } else if (!firstShareSeen && isDirectReferrerShare(reward)) {
                firstShareSeen = true;
                if (await isBonusPayable()) kept.push(reward);
            }
        }
        return kept;
    };
}

/** Pays the Frak share kept by `createFrakShareFilter` to the user as `welcome_bonus`. */
export function payFrakShareAsWelcomeBonus(
    rewards: CalculatedReward[],
    frakIdentityGroupId: string,
    userIdentityGroupId: string
): PolicyReward[] {
    return rewards.map((reward) =>
        reward.recipientIdentityGroupId === frakIdentityGroupId
            ? {
                  ...reward,
                  recipient: "welcome_bonus",
                  recipientIdentityGroupId: userIdentityGroupId,
              }
            : reward
    );
}

function isDirectReferrerShare(reward: CalculatedReward): boolean {
    return (
        reward.planStep === undefined &&
        reward.recipient === "referrer" &&
        (reward.chainDepth === undefined || reward.chainDepth === 1)
    );
}
