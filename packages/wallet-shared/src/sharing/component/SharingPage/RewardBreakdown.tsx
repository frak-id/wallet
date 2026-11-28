import type {
    Currency,
    EstimatedReward,
    SubscriptionRewards,
    SubscriptionStepRewards,
} from "@frak-labs/core-sdk";
import { formatAmount, getCurrencyAmountKey } from "@frak-labs/core-sdk";
import {
    buildPercentageExample,
    buildTierExample,
    formatEstimatedReward,
    isMatchedItemsBasis,
    type RewardExample,
} from "@frak-labs/core-sdk/rewards";
import { formatAmountRange } from "../../../common/utils/formatCurrency";
import * as styles from "./sharingPage.css";
import type { SharingT } from "./types";

type TieredReward = Extract<EstimatedReward, { payoutType: "tiered" }>;
type RewardTier = TieredReward["tiers"][number];

/**
 * Per-audience reward detail rendered inside the "How is my reward calculated?"
 * FAQ answer. Mirrors the explorer's campaign card: tier rows for tiered
 * rewards, a "X% of basket" line with a worked example for percentage rewards,
 * and the step ranges of a subscription plan. Fixed rewards carry no breakdown
 * and are skipped.
 */
export function RewardBreakdown({
    referrer,
    referee,
    minPurchaseValue,
    plan,
    currency,
    t,
}: {
    referrer?: EstimatedReward;
    referee?: EstimatedReward;
    minPurchaseValue?: number;
    plan?: SubscriptionRewards;
    currency?: Currency;
    t: SharingT;
}) {
    const sides = [
        {
            side: "referrer",
            label: t("sdk.sharingPage.faq.reward.referrerLabel"),
            reward: referrer,
        },
        {
            side: "referee",
            label: t("sdk.sharingPage.faq.reward.refereeLabel"),
            reward: referee,
        },
    ] as const;

    // A plan's offer-level rewards are its first payment only: the plan block replaces them.
    const blocks = sides.flatMap(({ side, label, reward }) => {
        if (plan) {
            const ranges = plan.steps.filter((range) => range[side]);
            return ranges.length > 0
                ? [
                      <PlanBlock
                          key={side}
                          label={label}
                          side={side}
                          ranges={ranges}
                          stepBy={plan.stepBy}
                          currency={currency}
                          t={t}
                      />,
                  ]
                : [];
        }
        return reward && hasBreakdown(reward)
            ? [
                  <RewardBlock
                      key={side}
                      label={label}
                      reward={reward}
                      minPurchaseValue={minPurchaseValue}
                      currency={currency}
                      t={t}
                  />,
              ]
            : [];
    });
    if (blocks.length === 0) return null;

    return <div className={styles.rewardBreakdown}>{blocks}</div>;
}

/** Whether a reward is worth a breakdown (percentage, or a tiered reward that
 * actually carries tiers — an empty tier list would render a bare label). */
function hasBreakdown(reward?: EstimatedReward): boolean {
    if (reward?.payoutType === "percentage") return true;
    if (reward?.payoutType === "tiered") return reward.tiers.length > 0;
    return false;
}

function RewardBlock({
    label,
    reward,
    minPurchaseValue,
    currency,
    t,
}: {
    label: string;
    reward: EstimatedReward;
    minPurchaseValue?: number;
    currency?: Currency;
    t: SharingT;
}) {
    const matchedItemsBasis = isMatchedItemsBasis(reward);
    return (
        <div className={styles.rewardBlock}>
            <span className={styles.rewardBlockLabel}>{label}</span>
            {reward.payoutType === "tiered"
                ? reward.tiers.map((tier) => (
                      <TierRow
                          key={tierKey(tier)}
                          tier={tier}
                          isMatchedItemsBasis={matchedItemsBasis}
                          currency={currency}
                          t={t}
                      />
                  ))
                : reward.payoutType === "percentage" && (
                      <PercentageRow
                          reward={reward}
                          minPurchaseValue={minPurchaseValue}
                          isMatchedItemsBasis={matchedItemsBasis}
                          t={t}
                      />
                  )}
        </div>
    );
}

function PlanBlock({
    label,
    side,
    ranges,
    stepBy = "cycle",
    currency,
    t,
}: {
    label: string;
    side: "referrer" | "referee";
    ranges: SubscriptionStepRewards[];
    stepBy?: NonNullable<SubscriptionRewards["stepBy"]>;
    currency?: Currency;
    t: SharingT;
}) {
    return (
        <div className={styles.rewardBlock}>
            <span className={styles.rewardBlockLabel}>{label}</span>
            <span className={styles.rewardExample}>
                {t(`sdk.sharingPage.faq.reward.plan.by_${stepBy}`)}
            </span>
            {ranges.map((range) => {
                const reward = range[side];
                return (
                    reward && (
                        <div
                            key={`${range.from}-${range.to}`}
                            className={styles.rewardRow}
                        >
                            <span>{planRangeLabel(range, stepBy, t)}</span>
                            <span className={styles.rewardRowValue}>
                                {planStepAmount(reward, currency, t)}
                            </span>
                        </div>
                    )
                );
            })}
        </div>
    );
}

/** Amount and duration plans count rewards; a cycle plan counts payments. */
function planRangeLabel(
    { from, to }: SubscriptionStepRewards,
    stepBy: NonNullable<SubscriptionRewards["stepBy"]>,
    t: SharingT
): string {
    if (from === 1 && to === 1) {
        return t("sdk.sharingPage.faq.reward.plan.first");
    }
    const byReward = stepBy !== "cycle";
    if (from === to) {
        return t(
            byReward
                ? "sdk.sharingPage.faq.reward.plan.reward"
                : "sdk.sharingPage.faq.reward.plan.payment",
            { from }
        );
    }
    return t(
        byReward
            ? "sdk.sharingPage.faq.reward.plan.rewards"
            : "sdk.sharingPage.faq.reward.plan.payments",
        { from, to }
    );
}

/** A percentage on a plan is a share of the payment, never of the checkout basket. */
function planStepAmount(
    reward: EstimatedReward,
    currency: Currency | undefined,
    t: SharingT
): string {
    if (reward.payoutType === "percentage") {
        return t("sdk.sharingPage.faq.reward.plan.percentOfPayment", {
            percent: reward.percent,
        });
    }
    const amount = formatEstimatedReward(reward, currency);
    return reward.payoutType === "tiered"
        ? t("sdk.sharingPage.card.upToAmount", { reward: amount })
        : amount;
}

function TierRow({
    tier,
    isMatchedItemsBasis,
    currency,
    t,
}: {
    tier: RewardTier;
    isMatchedItemsBasis: boolean;
    currency?: Currency;
    t: SharingT;
}) {
    const range =
        tier.maxValue == null
            ? t("sdk.sharingPage.faq.reward.tierAndAbove", {
                  min: formatAmount(tier.minValue, currency),
              })
            : formatAmountRange(tier.minValue, tier.maxValue, currency);

    if ("amount" in tier) {
        return (
            <div className={styles.rewardRow}>
                <span>{range}</span>
                <span className={styles.rewardRowValue}>
                    {formatAmount(
                        tier.amount[getCurrencyAmountKey(currency)],
                        currency
                    )}
                </span>
            </div>
        );
    }

    // `buildTierExample` assumes a whole-basket reference, wrong for a percent
    // applied only to matched items.
    const example = isMatchedItemsBasis
        ? undefined
        : buildTierExample(tier.percent, tier.minValue, tier.maxValue);
    return (
        <div className={styles.rewardRow}>
            <span>{range}</span>
            <span className={styles.rewardRowValue}>
                {t(
                    isMatchedItemsBasis
                        ? "sdk.sharingPage.faq.reward.percentOfEligible"
                        : "sdk.sharingPage.faq.reward.percentOfBasket",
                    { percent: tier.percent }
                )}
                {example && <ExampleText example={example} t={t} />}
            </span>
        </div>
    );
}

function PercentageRow({
    reward,
    minPurchaseValue,
    isMatchedItemsBasis,
    t,
}: {
    reward: Extract<EstimatedReward, { payoutType: "percentage" }>;
    minPurchaseValue?: number;
    isMatchedItemsBasis: boolean;
    t: SharingT;
}) {
    // `buildPercentageExample` assumes a whole-basket reference, wrong for a
    // percent applied only to matched items.
    const example = isMatchedItemsBasis
        ? undefined
        : buildPercentageExample(reward, minPurchaseValue);
    return (
        <div className={styles.rewardRow}>
            <span>
                {t(
                    isMatchedItemsBasis
                        ? "sdk.sharingPage.faq.reward.percentOfEligible"
                        : "sdk.sharingPage.faq.reward.percentOfBasket",
                    { percent: reward.percent }
                )}
            </span>
            {example && (
                <span className={styles.rewardRowValue}>
                    <ExampleText example={example} t={t} />
                </span>
            )}
        </div>
    );
}

function ExampleText({ example, t }: { example: RewardExample; t: SharingT }) {
    return (
        <span className={styles.rewardExample}>
            {t("sdk.sharingPage.faq.reward.percentExample", {
                reward: formatAmount(example.reward),
                basket: formatAmount(example.basket),
            })}
        </span>
    );
}

function tierKey(tier: RewardTier): string {
    const value = "amount" in tier ? tier.amount.eurAmount : tier.percent;
    return `${tier.minValue}-${tier.maxValue ?? "inf"}-${value}`;
}
