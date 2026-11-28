import type { EstimatedReward, SubscriptionRewards } from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import {
    buildPercentageExample,
    buildTierExample,
    isMatchedItemsBasis,
    type RewardExample,
} from "@frak-labs/core-sdk/rewards";
import { Badge } from "@frak-labs/design-system/components/Badge";
import { Box } from "@frak-labs/design-system/components/Box";
import { Spread } from "@frak-labs/design-system/components/Spread";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import {
    CalendarIcon,
    ClockIcon,
    CoinsIcon,
} from "@frak-labs/design-system/icons";
import { formatAmountRange } from "@frak-labs/wallet-shared";
import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { InfoCard, InfoRow } from "@/module/common/component/InfoCard";
import { InstructionList } from "@/module/common/component/InstructionList";
import type { CampaignView } from "../../campaignView";
import { planAmount } from "../../planAmount";
import type { PurchaseOffer, RewardOffer } from "../../rewardOffer";
import * as styles from "./index.css";

type FlatReward = Exclude<EstimatedReward, { payoutType: "tiered" }>;
type TieredReward = Extract<EstimatedReward, { payoutType: "tiered" }>;
type RewardTier = TieredReward["tiers"][number];

export function CampaignInfoSection({
    view,
    offer,
    merchantName,
}: {
    view: CampaignView | null;
    offer: RewardOffer;
    merchantName: string;
}) {
    const { t } = useTranslation();
    const isPlan = view?.isPlan === true;
    return (
        <>
            {view && (
                <CampaignInfoCards
                    view={view}
                    offer={offer}
                    merchantName={merchantName}
                />
            )}
            <InstructionList
                title={t("explorer.detail.instructions")}
                steps={[
                    {
                        title: t("explorer.detail.step1Title"),
                        description: t("explorer.detail.step1Description"),
                    },
                    {
                        title: step2Title(t, view),
                        description: t(
                            isPlan
                                ? "explorer.detail.step2DescriptionPlan"
                                : "explorer.detail.step2Description",
                            { name: merchantName }
                        ),
                    },
                    {
                        title: t("explorer.detail.step3Title"),
                        description: t("explorer.detail.step3Description"),
                    },
                ]}
            />
        </>
    );
}

function step2Title(t: TFunction, view: CampaignView | null): string {
    const amount = view?.headlineReferrerReward ?? "";
    if (!view?.isPlan) return t("explorer.detail.step2Title", { amount });
    const figure = {
        amount: planAmount(
            t,
            amount,
            { upTo: view.headlineUpTo, from: view.headlineFrom },
            true
        ),
    };
    return view.headlinePercent
        ? t("explorer.detail.step2TitlePlanPercent", figure)
        : t("explorer.detail.step2TitlePlan", figure);
}

function CampaignInfoCards({
    view,
    offer,
    merchantName,
}: {
    view: CampaignView;
    offer: RewardOffer;
    merchantName: string;
}) {
    const { t } = useTranslation();
    const { purchase } = offer;
    return (
        <>
            {view.status === "upcoming" && view.formattedStartDate && (
                <Badge
                    variant="info"
                    size="medium"
                    className={styles.startingBadge}
                >
                    <ClockIcon width={14} height={14} />
                    {t("explorer.detail.startingOn", {
                        date: view.formattedStartDate,
                    })}
                </Badge>
            )}
            {purchase && (
                <PurchaseSection
                    purchase={purchase}
                    minPurchase={view.minPurchaseAmount}
                    merchantName={merchantName}
                />
            )}
            {view.subscription && (
                <>
                    <PlanSection
                        audience="referrer"
                        subscription={view.subscription}
                        minPurchase={view.minPurchaseAmount}
                    />
                    <PlanSection
                        audience="referee"
                        subscription={view.subscription}
                        minPurchase={view.minPurchaseAmount}
                    />
                </>
            )}
            <InfoCard>
                {view.daysRemaining != null && view.formattedEndDate && (
                    <InfoRow
                        labelVariant="bodySmall"
                        labelColor="secondary"
                        label={t("explorer.detail.endsIn", {
                            count: view.daysRemaining,
                        })}
                        action={
                            <Text
                                variant="bodySmall"
                                weight="medium"
                                className={styles.infoValue}
                            >
                                <CalendarIcon width={14} height={14} />{" "}
                                {view.formattedEndDate}
                            </Text>
                        }
                    />
                )}
                {!view.subscription && view.referrer && (
                    <RewardRow
                        label={t("explorer.detail.referrerReward")}
                        reward={view.referrer}
                        minPurchase={view.minPurchaseAmount}
                    />
                )}
                {!view.subscription && view.referee && (
                    <RewardRow
                        label={t("explorer.detail.refereeReward")}
                        reward={view.referee}
                        minPurchase={view.minPurchaseAmount}
                    />
                )}
                <InfoRow
                    labelVariant="bodySmall"
                    labelColor="secondary"
                    label={t("explorer.detail.earningsAvailability")}
                    action={<AvailabilityValue view={view} />}
                />
                {view.minPurchaseDisplay && (
                    <InfoRow
                        labelVariant="bodySmall"
                        labelColor="secondary"
                        label={t(
                            view.subscription
                                ? "explorer.detail.plan.minPurchase"
                                : "explorer.detail.minPurchase"
                        )}
                        action={
                            <Text variant="bodySmall" weight="medium">
                                {view.minPurchaseDisplay}
                            </Text>
                        }
                    />
                )}
                {view.hasProductScope && (
                    <InfoRow
                        labelVariant="bodySmall"
                        labelColor="secondary"
                        label={t("explorer.detail.productScopeNote")}
                    />
                )}
            </InfoCard>
        </>
    );
}

function PurchaseSection({
    purchase,
    minPurchase,
    merchantName,
}: {
    purchase: PurchaseOffer;
    minPurchase: number | undefined;
    merchantName: string;
}) {
    const { t } = useTranslation();
    return (
        <OfferSection
            title={t("explorer.offer.purchaseTitle")}
            note={
                purchase.welcomeBonus &&
                t(
                    purchase.cashback
                        ? "explorer.offer.welcomeBonusNote"
                        : "explorer.offer.welcomeBonusOnlyNote",
                    { name: merchantName }
                )
            }
        >
            {purchase.isPlan ? (
                <AmountRow
                    label={t("explorer.offer.cashback")}
                    amount={planAmount(t, purchase.amount, purchase)}
                />
            ) : purchase.total ? (
                <RewardRow
                    label={t(
                        purchase.welcomeBonus
                            ? "explorer.offer.welcomeBonus"
                            : "explorer.offer.cashback"
                    )}
                    reward={purchase.total}
                    minPurchase={minPurchase}
                />
            ) : (
                <AmountRow
                    label={t("explorer.offer.welcomeBonus")}
                    amount={purchase.amount}
                />
            )}
        </OfferSection>
    );
}

function AvailabilityValue({ view }: { view: CampaignView }) {
    const { t } = useTranslation();
    const { pendingDays, subscription } = view;
    const text =
        view.isImmediate || pendingDays == null
            ? t(
                  subscription
                      ? "explorer.detail.plan.availabilityImmediate"
                      : "explorer.detail.immediate"
              )
            : t(
                  subscription
                      ? "explorer.detail.plan.availabilityPendingDays"
                      : "explorer.detail.pendingDays",
                  { count: pendingDays }
              );
    return (
        <Text variant="bodySmall" weight="medium">
            {text}
        </Text>
    );
}

function AmountRow({ label, amount }: { label: string; amount: string }) {
    return (
        <InfoRow
            labelVariant="bodySmall"
            labelColor="secondary"
            label={label}
            action={
                <Text
                    variant="bodySmall"
                    weight="medium"
                    className={styles.infoValue}
                >
                    <CoinsIcon width={16} height={16} /> {amount}
                </Text>
            }
        />
    );
}

type PlanAudience = "referrer" | "referee";

function PlanSection({
    audience,
    subscription,
    minPurchase,
}: {
    audience: PlanAudience;
    subscription: SubscriptionRewards;
    minPurchase: number | undefined;
}) {
    const { t } = useTranslation();
    const byReward =
        subscription.stepBy === "amount" || subscription.stepBy === "duration";
    const ranges = subscription.steps.flatMap(({ from, to, ...rewards }) => {
        const reward = rewards[audience];
        return reward ? [{ from, to, reward }] : [];
    });
    if (ranges.length === 0) return null;

    return (
        <OfferSection
            title={t(
                audience === "referrer"
                    ? "explorer.detail.referrerReward"
                    : "explorer.detail.refereeReward"
            )}
        >
            {ranges.map(({ from, to, reward }) => (
                <RewardRow
                    key={`${from}-${to}`}
                    label={
                        from === to
                            ? t(
                                  byReward
                                      ? "reward.plan.step.labelReward"
                                      : "reward.plan.step.label",
                                  { step: from }
                              )
                            : t(
                                  byReward
                                      ? "explorer.detail.plan.rewardRange"
                                      : "explorer.detail.plan.paymentRange",
                                  { from, to }
                              )
                    }
                    reward={reward}
                    minPurchase={minPurchase}
                    perPayment
                />
            ))}
        </OfferSection>
    );
}

function OfferSection({
    title,
    note,
    children,
}: {
    title: string;
    note?: string;
    children: ReactNode;
}) {
    return (
        <>
            <Text variant="bodySmall" color="secondary">
                {title}
            </Text>
            <Stack space="s">
                <InfoCard>{children}</InfoCard>
                {note && (
                    <Text variant="caption" color="tertiary">
                        {note}
                    </Text>
                )}
            </Stack>
        </>
    );
}

function RewardRow({
    label,
    reward,
    minPurchase,
    perPayment = false,
}: {
    label: string;
    reward: EstimatedReward;
    minPurchase: number | undefined;
    /** The reward is paid on each subscription payment, not on one basket. */
    perPayment?: boolean;
}) {
    if (reward.payoutType === "tiered") {
        return (
            <TieredRewardBlock
                label={label}
                reward={reward}
                perPayment={perPayment}
            />
        );
    }
    return (
        <InfoRow
            labelVariant="bodySmall"
            labelColor="secondary"
            align={reward.payoutType === "percentage" ? "top" : "center"}
            label={label}
            action={
                <RewardValue
                    reward={reward}
                    minPurchase={minPurchase}
                    perPayment={perPayment}
                />
            }
        />
    );
}

function percentKey(matchedItemsBasis: boolean, perPayment: boolean) {
    if (matchedItemsBasis) return "explorer.detail.percentOfEligible";
    return perPayment
        ? "explorer.detail.percentOfPayment"
        : "explorer.detail.percentOfBasket";
}

function RewardValue({
    reward,
    minPurchase,
    perPayment,
}: {
    reward: FlatReward;
    minPurchase: number | undefined;
    perPayment: boolean;
}) {
    const { t } = useTranslation();
    if (reward.payoutType === "fixed") {
        return (
            <Text
                variant="bodySmall"
                weight="medium"
                className={styles.infoValue}
            >
                <CoinsIcon width={16} height={16} />{" "}
                {formatAmount(reward.amount.eurAmount)}
            </Text>
        );
    }
    // `buildPercentageExample` assumes a whole-basket reference, wrong for a
    // percent applied only to matched items.
    const matchedItemsBasis = isMatchedItemsBasis(reward);
    const example =
        matchedItemsBasis || perPayment
            ? undefined
            : buildPercentageExample(reward, minPurchase);
    return (
        <Stack space="xxs" align="right">
            <Text
                variant="bodySmall"
                weight="medium"
                className={styles.infoValue}
            >
                <CoinsIcon width={16} height={16} />{" "}
                {t(percentKey(matchedItemsBasis, perPayment), {
                    percent: reward.percent,
                })}
            </Text>
            {example && <ExampleText example={example} />}
        </Stack>
    );
}

function TieredRewardBlock({
    label,
    reward,
    perPayment,
}: {
    label: string;
    reward: TieredReward;
    perPayment: boolean;
}) {
    const matchedItemsBasis = isMatchedItemsBasis(reward);
    return (
        <Box paddingX="m" paddingY="s" className={styles.tierBlock}>
            <Spread space="s">
                <Text variant="bodySmall" color="secondary" weight="bold">
                    {label}
                </Text>
                <CoinsIcon width={16} height={16} />
            </Spread>
            <Stack space="xs">
                {reward.tiers.map((tier) => (
                    <TierRow
                        key={tierKey(tier)}
                        tier={tier}
                        isMatchedItemsBasis={matchedItemsBasis}
                        perPayment={perPayment}
                    />
                ))}
            </Stack>
        </Box>
    );
}

function TierRow({
    tier,
    isMatchedItemsBasis,
    perPayment,
}: {
    tier: RewardTier;
    isMatchedItemsBasis: boolean;
    perPayment: boolean;
}) {
    const { t } = useTranslation();
    const range =
        tier.maxValue == null
            ? t("explorer.detail.tierAndAbove", {
                  min: formatAmount(tier.minValue),
              })
            : formatAmountRange(tier.minValue, tier.maxValue);

    if ("amount" in tier) {
        return (
            <Spread align="top" space="m">
                <Text variant="bodySmall" color="secondary">
                    {range}
                </Text>
                <Text variant="bodySmall" weight="medium">
                    {formatAmount(tier.amount.eurAmount)}
                </Text>
            </Spread>
        );
    }

    // `buildTierExample` assumes a whole-basket reference, wrong for a percent
    // applied only to matched items.
    const example =
        isMatchedItemsBasis || perPayment
            ? undefined
            : buildTierExample(tier.percent, tier.minValue, tier.maxValue);
    return (
        <Spread align="top" space="m">
            <Text variant="bodySmall" color="secondary">
                {range}
            </Text>
            <Stack space="xxs" align="right">
                <Text variant="bodySmall" weight="medium">
                    {t(percentKey(isMatchedItemsBasis, perPayment), {
                        percent: tier.percent,
                    })}
                </Text>
                {example && <ExampleText example={example} />}
            </Stack>
        </Spread>
    );
}

function ExampleText({ example }: { example: RewardExample }) {
    const { t } = useTranslation();
    return (
        <Text variant="tiny" color="tertiary">
            {t("explorer.detail.percentExample", {
                reward: formatAmount(example.reward),
                basket: formatAmount(example.basket),
            })}
        </Text>
    );
}

function tierKey(tier: RewardTier): string {
    const value = "amount" in tier ? tier.amount.eurAmount : tier.percent;
    return `${tier.minValue}-${tier.maxValue ?? "inf"}-${value}`;
}
