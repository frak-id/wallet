import type { EstimatedReward } from "@frak-labs/core-sdk";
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
import type { DefaultTranslationKey } from "@frak-labs/wallet-shared/types";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { InfoCard, InfoRow } from "@/module/common/component/InfoCard";
import { InstructionList } from "@/module/common/component/InstructionList";
import type { CampaignView } from "../../campaignView";
import type { RewardOffer } from "../../rewardOffer";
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
                        title: t("explorer.detail.step2Title", {
                            amount: view?.headlineReferrerReward ?? "",
                        }),
                        description: t("explorer.detail.step2Description", {
                            name: merchantName,
                        }),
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
    const welcome = purchase?.source === "welcome" ? purchase : undefined;
    const total = welcome ? welcome.total : purchase?.cashback;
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
                <OfferSection
                    title={t("explorer.offer.purchaseTitle")}
                    note={
                        welcome &&
                        t(
                            welcome.cashback
                                ? "explorer.offer.welcomeBonusNote"
                                : "explorer.offer.welcomeBonusOnlyNote",
                            { name: merchantName }
                        )
                    }
                >
                    {total ? (
                        <RewardRow
                            labelKey={
                                welcome
                                    ? "explorer.offer.welcomeBonus"
                                    : "explorer.offer.cashback"
                            }
                            reward={total}
                            minPurchase={view.minPurchaseAmount}
                        />
                    ) : (
                        <InfoRow
                            labelVariant="bodySmall"
                            labelColor="secondary"
                            label={t("explorer.offer.welcomeBonus")}
                            action={
                                <Text
                                    variant="bodySmall"
                                    weight="medium"
                                    className={styles.infoValue}
                                >
                                    <CoinsIcon width={16} height={16} />{" "}
                                    {purchase.amount}
                                </Text>
                            }
                        />
                    )}
                </OfferSection>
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
                {view.referrer && (
                    <RewardRow
                        labelKey="explorer.detail.referrerReward"
                        reward={view.referrer}
                        minPurchase={view.minPurchaseAmount}
                    />
                )}
                {view.referee && (
                    <RewardRow
                        labelKey="explorer.detail.refereeReward"
                        reward={view.referee}
                        minPurchase={view.minPurchaseAmount}
                    />
                )}
                <InfoRow
                    labelVariant="bodySmall"
                    labelColor="secondary"
                    label={t("explorer.detail.earningsAvailability")}
                    action={
                        <Text variant="bodySmall" weight="medium">
                            {view.isImmediate || view.pendingDays == null
                                ? t("explorer.detail.immediate")
                                : t("explorer.detail.pendingDays", {
                                      count: view.pendingDays,
                                  })}
                        </Text>
                    }
                />
                {view.minPurchaseDisplay && (
                    <InfoRow
                        labelVariant="bodySmall"
                        labelColor="secondary"
                        label={t("explorer.detail.minPurchase")}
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
    labelKey,
    reward,
    minPurchase,
}: {
    labelKey: DefaultTranslationKey;
    reward: EstimatedReward;
    minPurchase: number | undefined;
}) {
    const { t } = useTranslation();
    if (reward.payoutType === "tiered") {
        return <TieredRewardBlock labelKey={labelKey} reward={reward} />;
    }
    return (
        <InfoRow
            labelVariant="bodySmall"
            labelColor="secondary"
            align={reward.payoutType === "percentage" ? "top" : "center"}
            label={t(labelKey)}
            action={<RewardValue reward={reward} minPurchase={minPurchase} />}
        />
    );
}

function RewardValue({
    reward,
    minPurchase,
}: {
    reward: FlatReward;
    minPurchase: number | undefined;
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
    const example = matchedItemsBasis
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
                {t(
                    matchedItemsBasis
                        ? "explorer.detail.percentOfEligible"
                        : "explorer.detail.percentOfBasket",
                    { percent: reward.percent }
                )}
            </Text>
            {example && <ExampleText example={example} />}
        </Stack>
    );
}

function TieredRewardBlock({
    labelKey,
    reward,
}: {
    labelKey: DefaultTranslationKey;
    reward: TieredReward;
}) {
    const { t } = useTranslation();
    const matchedItemsBasis = isMatchedItemsBasis(reward);
    return (
        <Box paddingX="m" paddingY="s" className={styles.tierBlock}>
            <Spread space="s">
                <Text variant="bodySmall" color="secondary" weight="bold">
                    {t(labelKey)}
                </Text>
                <CoinsIcon width={16} height={16} />
            </Spread>
            <Stack space="xs">
                {reward.tiers.map((tier) => (
                    <TierRow
                        key={tierKey(tier)}
                        tier={tier}
                        isMatchedItemsBasis={matchedItemsBasis}
                    />
                ))}
            </Stack>
        </Box>
    );
}

function TierRow({
    tier,
    isMatchedItemsBasis,
}: {
    tier: RewardTier;
    isMatchedItemsBasis: boolean;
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
    const example = isMatchedItemsBasis
        ? undefined
        : buildTierExample(tier.percent, tier.minValue, tier.maxValue);
    return (
        <Spread align="top" space="m">
            <Text variant="bodySmall" color="secondary">
                {range}
            </Text>
            <Stack space="xxs" align="right">
                <Text variant="bodySmall" weight="medium">
                    {t(
                        isMatchedItemsBasis
                            ? "explorer.detail.percentOfEligible"
                            : "explorer.detail.percentOfBasket",
                        { percent: tier.percent }
                    )}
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
