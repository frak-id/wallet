import { Badge } from "@frak-labs/design-system/components/Badge";
import { Card } from "@frak-labs/design-system/components/Card";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { RefreshIcon } from "@frak-labs/design-system/icons";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { PlanTotalsSummary } from "@/module/campaigns/component/Creation/RewardCampaign/SubscriptionFields";
import {
    DEFAULT_INACTIVITY_DAYS,
    formatMoney,
    periodMoments,
    periodTitle,
    planLastStep,
    planTotalLabels,
    progressionLabel,
    readPlan,
} from "@/module/campaigns/component/Creation/RewardCampaign/subscription";
import type {
    CampaignRuleDefinition,
    RewardDefinition,
} from "@/types/Campaign";
import * as styles from "./campaign-details-sheet.css";
import { DefinitionRow, ValueText } from "./DefinitionRow";
import { Section } from "./parts";
import { RewardValue } from "./RewardValue";

const RECIPIENTS = ["referrer", "referee"] as const;
const CONFIG = "campaigns.details.config.subscription";

type Cycles = NonNullable<RewardDefinition["cycles"]>;
type SubscriptionRule = NonNullable<CampaignRuleDefinition["subscription"]>;

/** The rule's step size in the wizard's shape, for the step captions. */
const stepSize = (subscription: SubscriptionRule) => ({
    stepBy: subscription.stepBy ?? ("cycle" as const),
    stepAmount: subscription.stepAmount ?? ("" as const),
    stepDays: subscription.stepDays ?? ("" as const),
});

/** A stored range named like the wizard's periods: "Payment 1", "Rewards 2 to 5". */
function cycleLabel(
    t: TFunction,
    cycles: Cycles,
    subscription: SubscriptionRule,
    planEnd: number
): string {
    return periodTitle(
        t,
        subscription.stepBy ?? "cycle",
        cycles,
        cycles.from === 1 && cycles.to === planEnd
    );
}

function RecipientPlan({
    recipient,
    rewards,
    subscription,
    currency,
    stepAmount,
}: {
    recipient: (typeof RECIPIENTS)[number];
    rewards: RewardDefinition[];
    subscription: SubscriptionRule;
    currency: string;
    stepAmount?: string;
}) {
    const { t } = useTranslation();
    const ranged = rewards
        .flatMap((reward) =>
            reward.cycles ? [{ reward, cycles: reward.cycles }] : []
        )
        .sort((a, b) => a.cycles.from - b.cycles.from);
    const planEnd = Math.max(0, ...ranged.map((r) => r.cycles.to));
    return (
        <Card radius="m">
            <Stack space="s">
                <div className={styles.rewardHeader}>
                    <Badge
                        variant={recipient === "referrer" ? "info" : "success"}
                        size="small"
                    >
                        {t(
                            `campaigns.details.config.rewards.recipient.${recipient}`
                        )}
                    </Badge>
                    <Text variant="caption" color="tertiary">
                        {t(
                            `campaigns.details.config.rewards.recipientHint.${recipient}`
                        )}
                    </Text>
                </div>
                <div>
                    {ranged.map(({ reward, cycles }) => (
                        <DefinitionRow
                            key={`${cycles.from}-${cycles.to}`}
                            label={cycleLabel(t, cycles, subscription, planEnd)}
                            hint={periodMoments(
                                t,
                                stepSize(subscription),
                                currency,
                                cycles.from,
                                cycles.to
                            )}
                        >
                            <RewardValue
                                reward={reward}
                                currency={currency}
                                stepAmount={stepAmount}
                            />
                        </DefinitionRow>
                    ))}
                </div>
            </Stack>
        </Card>
    );
}

/** Plan totals and Frak's commission, as the wizard showed them; a plan the editor can't read has none. */
function PlanTotals({
    rewards,
    subscription,
    currency,
}: {
    rewards: RewardDefinition[];
    subscription: SubscriptionRule;
    currency: string;
}) {
    const { t, i18n } = useTranslation();
    const plan = readPlan(rewards);
    if (!plan || rewards.length === 0) return null;
    return (
        <PlanTotalsSummary
            labels={planTotalLabels(
                {
                    ...plan,
                    stepBy: subscription.stepBy ?? "cycle",
                    stepAmount: subscription.stepAmount ?? "",
                },
                { t, glyph: currency, locale: i18n.language }
            )}
        />
    );
}

/** What starts a plan and what unlocks, counts toward and expires its later rewards. */
export function SubscriptionTriggerSection({
    rewards,
    subscription,
    currency,
}: {
    rewards: RewardDefinition[];
    subscription: SubscriptionRule;
    currency: string;
}) {
    const { t } = useTranslation();
    const stepBy = subscription.stepBy ?? "cycle";
    const lastStep = planLastStep(rewards.map((reward) => reward.cycles?.to));
    return (
        <Section title={t("campaigns.details.config.trigger.title")}>
            <Card radius="m">
                <Stack space="m">
                    <div className={styles.triggerCallout}>
                        <span className={styles.triggerIcon}>
                            <RefreshIcon width={20} height={20} />
                        </span>
                        <Stack space="xxs">
                            <Text variant="body" weight="medium">
                                {t(`${CONFIG}.trigger`)}
                            </Text>
                            <Text variant="bodySmall" color="secondary">
                                {t(`${CONFIG}.triggerDescription`)}
                            </Text>
                        </Stack>
                    </div>
                    <div className={styles.editDivider} />
                    <div>
                        <DefinitionRow label={t(`${CONFIG}.firstReward`)}>
                            <ValueText>
                                {t(`${CONFIG}.firstRewardValue`)}
                            </ValueText>
                        </DefinitionRow>
                        <DefinitionRow label={t(`${CONFIG}.nextRewards`)}>
                            <ValueText>
                                {progressionLabel(t, subscription, currency)}
                            </ValueText>
                        </DefinitionRow>
                        {lastStep !== undefined && (
                            <DefinitionRow label={t(`${CONFIG}.planEnd`)}>
                                <ValueText>
                                    {t(`${CONFIG}.planEndValue.${stepBy}`, {
                                        step: lastStep,
                                    })}
                                </ValueText>
                            </DefinitionRow>
                        )}
                        <DefinitionRow label={t(`${CONFIG}.countedPayments`)}>
                            <ValueText>
                                {t(`${CONFIG}.countedPaymentsValue`, {
                                    amount: formatMoney(0, currency),
                                })}
                            </ValueText>
                        </DefinitionRow>
                        <DefinitionRow label={t(`${CONFIG}.inactivity`)}>
                            <ValueText>
                                {t(`${CONFIG}.inactivityValue`, {
                                    count:
                                        subscription.inactivityDays ??
                                        DEFAULT_INACTIVITY_DAYS,
                                })}
                            </ValueText>
                        </DefinitionRow>
                    </div>
                </Stack>
            </Card>
        </Section>
    );
}

/** Rewards of a subscription campaign by plan step, and what the plan costs per subscriber. */
export function SubscriptionRewardsSection({
    rewards,
    subscription,
    currency,
}: {
    rewards: RewardDefinition[];
    subscription: SubscriptionRule;
    currency: string;
}) {
    const { t } = useTranslation();
    const stepAmount =
        subscription.stepBy === "amount" && subscription.stepAmount
            ? formatMoney(subscription.stepAmount, currency)
            : undefined;
    return (
        <Section title={t(`${CONFIG}.title`)}>
            <Stack space="m">
                {rewards.length === 0 && (
                    <Card radius="m">
                        <Text variant="bodySmall" color="secondary">
                            {t("campaigns.details.config.rewards.empty")}
                        </Text>
                    </Card>
                )}
                {RECIPIENTS.map((recipient) => {
                    const own = rewards.filter(
                        (r) => r.recipient === recipient
                    );
                    return own.length > 0 ? (
                        <RecipientPlan
                            key={recipient}
                            recipient={recipient}
                            rewards={own}
                            subscription={subscription}
                            currency={currency}
                            stepAmount={stepAmount}
                        />
                    ) : null;
                })}
                <PlanTotals
                    rewards={rewards}
                    subscription={subscription}
                    currency={currency}
                />
            </Stack>
        </Section>
    );
}
