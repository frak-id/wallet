import { Card } from "@frak-labs/design-system/components/Card";
import { FieldError } from "@frak-labs/design-system/components/FieldError";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { ArrowRightIcon, PlusIcon } from "@frak-labs/design-system/icons";
import type { TFunction } from "i18next";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
    type Control,
    Controller,
    type UseFieldArrayAppend,
    type UseFormSetValue,
    useFieldArray,
    useWatch,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Button } from "@/module/common/component/Button";
import { Input } from "@/module/forms/Input";
import {
    CpaSplit,
    type CpaSplitProps,
    useFixedSplitLabels,
    usePercentSplitLabels,
} from "./CpaReveal";
import { useCurrencyGlyph } from "./currencyGlyph";
import { TriggeredRow } from "./RevealParts";
import * as styles from "./reward.css";
import { StepperField } from "./StepperField";
import { PlanTotalsSummary } from "./SubscriptionFields";
import {
    addedPeriod,
    emptyPeriod,
    formatMoney,
    formatPercent,
    MAX_PLAN_STEPS,
    periodSplitMismatch,
    periodTitle,
    periodUnit,
    planTotalLabels,
    type StepBy,
    stepAfter,
    stepMoment,
    type VisibleIssue,
    visibleIssues,
} from "./subscription";
import { TierDelete, TierField } from "./TierCard";
import type { RewardFormValues } from "./utils";

type SplitLabels = Omit<
    CpaSplitProps,
    "control" | "setValue" | "unit" | "cpaName" | "ambName" | "refName"
>;

type PlanModel = "fixed" | "percentage";

const PERIODS_KEY = "campaigns.create.reward.subscription.periods";

function issueMessage(t: TFunction, issue: VisibleIssue, stepBy: StepBy) {
    const key = `${PERIODS_KEY}.issues` as const;
    switch (issue) {
        case "range":
            return t(`${key}.range.${stepBy}`, { max: MAX_PLAN_STEPS });
        case "bounds":
            return t(`${key}.bounds`);
        case "edgeEmpty":
            return t(`${key}.edgeEmpty`);
        case "firstMissing":
            return t(`${key}.firstMissing`);
    }
}

/** "First payment → Renewal 4", or "Day 30" for a one-step period. */
function momentCaption(
    t: TFunction,
    values: Pick<RewardFormValues, "stepBy" | "stepAmount" | "stepDays">,
    glyph: string,
    from: number | "",
    to: number | ""
): string | undefined {
    if (from === "") return undefined;
    const momentAt = (step: number) => stepMoment(t, values, step, glyph);
    const start = momentAt(from);
    const end = to === "" || to === from ? undefined : momentAt(Number(to));
    if (!start) return undefined;
    return end ? `${start} → ${end}` : start;
}

function PeriodRange({
    control,
    index,
    from,
    stepBy,
    isLast,
}: {
    control: Control<RewardFormValues>;
    index: number;
    from: number | "";
    stepBy: StepBy;
    isLast: boolean;
}) {
    const { t } = useTranslation();
    const fromId = `period-${index}-from`;
    return (
        <Inline space="xxs" alignY="bottom" wrap={false}>
            <TierField
                label={t(`${PERIODS_KEY}.range.${stepBy}`)}
                htmlFor={fromId}
            >
                <Input
                    id={fromId}
                    variant="bare"
                    tone="elevated"
                    value={from}
                    disabled
                />
            </TierField>
            <span className={styles.tierArrow}>
                <ArrowRightIcon width={24} height={24} />
            </span>
            <TierField>
                <Controller
                    control={control}
                    name={`periods.${index}.to`}
                    render={({ field }) => (
                        <StepperField
                            field={field}
                            tone="elevated"
                            ariaLabel={t(`${PERIODS_KEY}.toLabel.${stepBy}`)}
                            placeholder={t(
                                isLast
                                    ? `${PERIODS_KEY}.lastPlaceholder`
                                    : `${PERIODS_KEY}.toPlaceholder`
                            )}
                        />
                    )}
                />
            </TierField>
        </Inline>
    );
}

/** A collapsed period on one line: its steps, then what each side earns. */
function PeriodSummary({
    control,
    index,
    unit,
    title,
}: {
    control: Control<RewardFormValues>;
    index: number;
    unit: "amount" | "percent";
    title: string;
}) {
    const { t, i18n } = useTranslation();
    const glyph = useCurrencyGlyph();
    const period = useWatch({ control, name: `periods.${index}` });
    const own = unit === "percent" ? period?.percent : period?.amount;
    const show = (value: number | "" | undefined) =>
        unit === "percent"
            ? formatPercent(Number(value) || 0, i18n.language)
            : formatMoney(Number(value) || 0, glyph);
    return (
        <Text variant="bodySmall" color="secondary">
            {t(`${PERIODS_KEY}.summary`, {
                title,
                ambassador: show(own?.ambassador),
                referee: show(own?.referee),
            })}
        </Text>
    );
}

type PeriodCardProps = {
    control: Control<RewardFormValues>;
    setValue: UseFormSetValue<RewardFormValues>;
    index: number;
    count: number;
    unit: "amount" | "percent";
    labels: SplitLabels;
    onRemove: (index: number) => void;
};

/** One period; it watches only its own end, the one before it and the step size. */
const PeriodCard = memo(function PeriodCard({
    control,
    setValue,
    index,
    count,
    unit,
    labels,
    onRemove,
}: PeriodCardProps) {
    const { t } = useTranslation();
    const glyph = useCurrencyGlyph();
    const [collapsed, setCollapsed] = useState(false);
    const period = useWatch({ control, name: `periods.${index}` });
    const splitMismatch =
        period !== undefined && periodSplitMismatch(period[unit]);
    // The split error is drawn inside the expanded card only.
    useEffect(() => {
        if (splitMismatch) setCollapsed(false);
    }, [splitMismatch]);
    const [stepBy, stepAmount, stepDays] = useWatch({
        control,
        name: ["stepBy", "stepAmount", "stepDays"],
    });
    const to = useWatch({ control, name: `periods.${index}.to` }) ?? "";
    const previousTo = useWatch({
        control,
        name: `periods.${Math.max(index - 1, 0)}.to`,
    });
    const from = index === 0 ? 1 : stepAfter(previousTo);
    const title = periodTitle(t, stepBy, { from, to }, count === 1);
    const moment = momentCaption(
        t,
        { stepBy, stepAmount, stepDays },
        glyph,
        from,
        to
    );
    const isLast = index === count - 1;
    const remove = index > 0 && (
        <TierDelete
            onRemove={() => onRemove(index)}
            label={t(`${PERIODS_KEY}.remove`, { title })}
        />
    );
    if (collapsed) {
        return (
            <Card variant="tertiary" radius="m">
                <Inline space="m" align="space-between" alignY="center">
                    <PeriodSummary
                        control={control}
                        index={index}
                        unit={unit}
                        title={title}
                    />
                    <Inline space="xs" alignY="center">
                        <Button
                            type="button"
                            variant="ghost"
                            size="small"
                            aria-expanded={false}
                            aria-label={t(`${PERIODS_KEY}.expandLabel`, {
                                title,
                            })}
                            onClick={() => setCollapsed(false)}
                        >
                            {t(`${PERIODS_KEY}.expand`)}
                        </Button>
                        {remove}
                    </Inline>
                </Inline>
            </Card>
        );
    }
    return (
        <Card variant="tertiary" radius="m">
            <Stack space="m">
                <Inline space="none" align="space-between" alignY="center">
                    <Stack space="none">
                        <Text variant="body">{title}</Text>
                        {moment && (
                            <Text variant="caption" color="tertiary">
                                {moment}
                            </Text>
                        )}
                    </Stack>
                    <Inline space="xs" alignY="center">
                        <Button
                            type="button"
                            variant="ghost"
                            size="small"
                            aria-expanded
                            disabled={to === "" || splitMismatch}
                            aria-label={t(`${PERIODS_KEY}.collapseLabel`, {
                                title,
                            })}
                            onClick={() => setCollapsed(true)}
                        >
                            {t(`${PERIODS_KEY}.collapse`)}
                        </Button>
                        {remove}
                    </Inline>
                </Inline>
                <PeriodRange
                    control={control}
                    index={index}
                    from={from}
                    stepBy={stepBy}
                    isLast={isLast}
                />
                {isLast && to !== MAX_PLAN_STEPS && (
                    <Inline space="none">
                        <Button
                            type="button"
                            variant="ghost"
                            size="small"
                            onClick={() =>
                                setValue(
                                    `periods.${index}.to`,
                                    MAX_PLAN_STEPS,
                                    { shouldDirty: true, shouldValidate: true }
                                )
                            }
                        >
                            {t(`${PERIODS_KEY}.untilEnd`, {
                                max: MAX_PLAN_STEPS,
                            })}
                        </Button>
                    </Inline>
                )}
                <CpaSplit
                    control={control}
                    setValue={setValue}
                    unit={unit}
                    cpaName={`periods.${index}.${unit}.cpa`}
                    ambName={`periods.${index}.${unit}.ambassador`}
                    refName={`periods.${index}.${unit}.referee`}
                    {...labels}
                />
            </Stack>
        </Card>
    );
});

/** The split labels of the model, priced per reward; a percentage reads per payment, or per step amount. */
function useSplitLabels(unit: "amount" | "percent", stepBy: StepBy) {
    const { t } = useTranslation();
    const fixed = useFixedSplitLabels();
    const percent = usePercentSplitLabels(
        stepBy === "amount"
            ? t("campaigns.create.reward.subscription.percentStepHint")
            : t("campaigns.create.reward.subscription.percentHint")
    );
    return useMemo(
        () =>
            unit === "percent"
                ? {
                      ...percent,
                      cpaLabel: t(
                          "campaigns.create.reward.subscription.cpaLabelPercent"
                      ),
                      perReward: true,
                  }
                : {
                      ...fixed,
                      cpaLabel: t(
                          "campaigns.create.reward.fixed.cpaLabelReward"
                      ),
                      perReward: true,
                  },
        [unit, percent, fixed, t]
    );
}

/** What the whole plan needs to show: its blocking issues, its hint and its totals. */
function PlanSummary({
    control,
    model,
}: {
    control: Control<RewardFormValues>;
    model: PlanModel;
}) {
    const { t, i18n } = useTranslation();
    const glyph = useCurrencyGlyph();
    const [periods, stepBy, stepAmount] = useWatch({
        control,
        name: ["periods", "stepBy", "stepAmount"],
    });
    const values = { periods, model, stepBy, stepAmount };
    return (
        <>
            {visibleIssues(values).map((issue) => (
                <FieldError key={issue}>
                    {issueMessage(t, issue, stepBy)}
                </FieldError>
            ))}

            <Text variant="caption" color="tertiary">
                {t(`${PERIODS_KEY}.hint.${stepBy}`, { max: MAX_PLAN_STEPS })}
            </Text>

            <PlanTotalsSummary
                labels={planTotalLabels(values, {
                    t,
                    glyph,
                    locale: i18n.language,
                })}
            />
        </>
    );
}

/** Splits the last period in two, or says there is nothing left to split. */
function AddPeriodButton({
    control,
    setValue,
    append,
}: {
    control: Control<RewardFormValues>;
    setValue: UseFormSetValue<RewardFormValues>;
    append: UseFieldArrayAppend<RewardFormValues, "periods">;
}) {
    const { t } = useTranslation();
    const periods = useWatch({ control, name: "periods" });
    const added = addedPeriod(periods);
    return (
        <Button
            type="button"
            variant="primary"
            size="small"
            data-tour="campaign-reward-add-period"
            disabled={added === undefined}
            rightIcon={<PlusIcon width={16} height={16} />}
            onClick={() => {
                if (!added) return;
                if (added.shortenLastTo !== undefined) {
                    setValue(
                        `periods.${periods.length - 1}.to`,
                        added.shortenLastTo,
                        { shouldDirty: true, shouldValidate: true }
                    );
                }
                append({ ...emptyPeriod(), to: added.to });
            }}
        >
            {t(`${PERIODS_KEY}.add`)}
        </Button>
    );
}

/** Fixed and % subscription rewards: the shared CPA split once per plan period. */
export function SubscriptionPeriodsReveal({
    control,
    setValue,
    model,
}: {
    control: Control<RewardFormValues>;
    setValue: UseFormSetValue<RewardFormValues>;
    model: PlanModel;
}) {
    const { t } = useTranslation();
    const unit = periodUnit(model);
    const { fields, append, remove } = useFieldArray({
        control,
        name: "periods",
    });
    const stepBy = useWatch({ control, name: "stepBy" });
    const labels = useSplitLabels(unit, stepBy);
    const removePeriod = useCallback(
        (index: number) => remove(index),
        [remove]
    );
    const count = fields.length;

    return (
        <Stack space="m">
            <Stack space="xxs">
                <Text variant="bodySmall" weight="medium" color="secondary">
                    {t("campaigns.create.reward.value.label")}
                </Text>
                <Text variant="caption" color="tertiary">
                    {t(`${PERIODS_KEY}.description`)}
                </Text>
            </Stack>

            {fields.map((row, index) => (
                <PeriodCard
                    key={row.id}
                    control={control}
                    setValue={setValue}
                    index={index}
                    count={count}
                    unit={unit}
                    labels={labels}
                    onRemove={removePeriod}
                />
            ))}

            <Inline space="none">
                <AddPeriodButton
                    control={control}
                    setValue={setValue}
                    append={append}
                />
            </Inline>

            <PlanSummary control={control} model={model} />

            <TriggeredRow />
        </Stack>
    );
}
