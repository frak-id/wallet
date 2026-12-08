import { Stack } from "@frak-labs/design-system/components/Stack";
import { useTranslation } from "react-i18next";
import {
    periodMoments,
    periodStart,
    periodTitle,
    periodValues,
    planLastStep,
    planTotalLabels,
    progressionLabel,
} from "@/module/campaigns/component/Creation/RewardCampaign/subscription";
import type { RewardFormValues } from "@/module/campaigns/component/Creation/RewardCampaign/utils";
import {
    DetailRow,
    DetailValue,
    DetailValueWithHint,
} from "@/module/common/component/DetailRow";

const KEY = "campaigns.create.validation.subscription";

/** One row per plan period: who gets what on each of its steps, and when those steps unlock. */
function PeriodRows({
    reward,
    glyph,
}: {
    reward: RewardFormValues;
    glyph: string;
}) {
    const { t } = useTranslation();
    const suffix = reward.model === "percentage" ? "%" : glyph;
    return reward.periods.map((period, index) => {
        const from = periodStart(reward.periods, index);
        const title = periodTitle(
            t,
            reward.stepBy,
            { from, to: period.to },
            reward.periods.length === 1
        );
        const own = periodValues(period, reward.model);
        return (
            <DetailRow
                key={`${from}-${period.to}`}
                label={title}
                hint={periodMoments(t, reward, glyph, from, period.to)}
                tall
            >
                <Stack space="xxs" align="right">
                    <DetailValue>
                        {t("campaigns.create.validation.ambassador", {
                            value: `${Number(own.ambassador) || 0}${suffix}`,
                        })}
                    </DetailValue>
                    <DetailValue>
                        {t("campaigns.create.validation.referee", {
                            value: `${Number(own.referee) || 0}${suffix}`,
                        })}
                    </DetailValue>
                </Stack>
            </DetailRow>
        );
    });
}

/** How rewards after the first payment unlock, and the step the plan ends on. */
function ProgressionRow({
    reward,
    glyph,
}: {
    reward: RewardFormValues;
    glyph: string;
}) {
    const { t } = useTranslation();
    const label = t(`${KEY}.progression.label`);
    const value = progressionLabel(t, reward, glyph);
    const lastStep = planLastStep(reward.periods.map((period) => period.to));
    if (lastStep === undefined) {
        return (
            <DetailRow label={label}>
                <DetailValue>{value}</DetailValue>
            </DetailRow>
        );
    }
    return (
        <DetailRow label={label} tall>
            <DetailValueWithHint
                hint={t(`${KEY}.planEnd.${reward.stepBy}`, { step: lastStep })}
            >
                {value}
            </DetailValueWithHint>
        </DetailRow>
    );
}

/** Subscription campaigns: progression, each period, plan cost and reward expiry. */
export function SubscriptionRewardRows({
    reward,
    currencyGlyph,
}: {
    reward: RewardFormValues;
    currencyGlyph: string;
}) {
    const { t, i18n } = useTranslation();

    if (reward.unsupportedSubscription) {
        return (
            <DetailRow label={t("campaigns.create.validation.rewards")}>
                <DetailValue>{t(`${KEY}.unchanged`)}</DetailValue>
            </DetailRow>
        );
    }

    const totals = planTotalLabels(reward, {
        t,
        glyph: currencyGlyph,
        locale: i18n.language,
    });
    return (
        <>
            <ProgressionRow reward={reward} glyph={currencyGlyph} />
            <PeriodRows reward={reward} glyph={currencyGlyph} />
            <DetailRow label={t(`${KEY}.planCpa`)} tall>
                <Stack space="xxs" align="right">
                    <DetailValue>{totals.cpa}</DetailValue>
                    <DetailValue muted>
                        {t(`${KEY}.planCpaSplit`, {
                            referrer: totals.referrer,
                            referee: totals.referee,
                            commission: totals.commission,
                        })}
                    </DetailValue>
                </Stack>
            </DetailRow>
            <DetailRow label={t(`${KEY}.inactivity`)} tall>
                <DetailValueWithHint hint={t(`${KEY}.inactivityHint`)}>
                    {t(`${KEY}.inactivityValue`, {
                        count: Number(reward.inactivityDays),
                    })}
                </DetailValueWithHint>
            </DetailRow>
        </>
    );
}
