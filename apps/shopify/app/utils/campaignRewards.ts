import { type Currency, formatAmount } from "@frak-labs/core-sdk";
import type { CampaignListItem } from "app/services.server/backendMerchant";

export type ListedReward = CampaignListItem["rewards"][number];

type Translate = (key: string, options?: Record<string, unknown>) => string;

export const isSubscriptionCampaign = (rewards: readonly ListedReward[]) =>
    rewards.some((reward) => reward.cycles !== undefined);

/** "Ambassador: 5 € (rewards 2 to 5)"; the range only shows on a plan reward. */
export function rewardLine(
    reward: ListedReward,
    { t, currency }: { t: Translate; currency: Currency }
): string {
    const who =
        reward.recipient === "referrer"
            ? t("status.campaign.referrer")
            : t("status.campaign.referee");
    const value =
        reward.amountType === "fixed"
            ? formatAmount(reward.amount, currency)
            : reward.amountType === "percentage"
              ? `${reward.percent}%`
              : t("status.campaign.tiered");
    const { cycles } = reward;
    if (!cycles) return `${who}: ${value}`;
    const range =
        cycles.from === cycles.to
            ? t("status.campaign.step", { from: cycles.from })
            : t("status.campaign.steps", { from: cycles.from, to: cycles.to });
    return `${who}: ${value} (${range})`;
}
