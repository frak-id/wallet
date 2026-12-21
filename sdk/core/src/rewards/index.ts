// Framework-agnostic reward display logic, depending only on core-sdk's own
// reward types so it stays safe to ship inside the published SDK.

export type { RewardKind } from "../types";
export type { ProductDetails } from "../types/product";
export type { RewardAmountParts } from "../utils/format/formatAmountParts";
export {
    excludesSubscriptionOrders,
    extractMinPurchaseAmount,
    extractStartDate,
} from "./conditions";
export {
    buildPercentageExample,
    buildTierExample,
    pickFlatBasket,
    pickTierBasket,
    type RewardExample,
} from "./example";
export {
    applyRewardPlaceholder,
    formatEstimatedReward,
    formatEstimatedRewardParts,
    formatRewardOrHide,
} from "./format";
export { parseInteractionTypeKey } from "./interactionKey";
export { matchesProductScope } from "./matchesProductScope";
export {
    ARRAY_OPERATORS,
    EXISTENCE_OPERATORS,
    NEGATIVE_OPERATORS,
    SCALAR_OPERATORS,
    STRING_OPERATORS,
} from "./operators";
export { formatPromotionEnd, isChristmasPromotion } from "./promotion";
export { parseRewardKind } from "./rewardKind";
export {
    type RewardPrefixKind,
    type RewardPrefixMatch,
    rewardPrefixBefore,
} from "./rewardPrefix";
export {
    type BestReward,
    type DisplayCampaign,
    formatBestReward,
    isPlanReward,
    type RewardAudience,
    type SelectDisplayCampaignOptions,
    selectBestReward,
    selectDisplayCampaign,
} from "./select";
export { getRewardValue, isMatchedItemsBasis } from "./value";
