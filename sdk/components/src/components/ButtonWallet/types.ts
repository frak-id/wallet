import type { InteractionTypeKey, RewardKind } from "@frak-labs/core-sdk";

/**
 * The props type for {@link ButtonWallet}.
 * @inline
 */
export type ButtonWalletProps = {
    placement?: string;
    /**
     * Classname to apply to the button
     */
    classname?: string;
    /**
     * Do we display the reward on the button?
     * @defaultValue `false`
     */
    useReward?: boolean;
    /**
     * Target interaction behind this sharing action (will be used to get the right reward to display)
     */
    targetInteraction?: InteractionTypeKey;
    /**
     * Kind of order behind this surface: `"purchase"` never advertises a
     * subscription campaign, `"subscription"` prefers one. Unset when unknown
     * or when the product offers both; a placement's `rewardKind` wins.
     */
    rewardKind?: RewardKind;
};
