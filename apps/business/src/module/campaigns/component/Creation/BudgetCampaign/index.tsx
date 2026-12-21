import { FieldError } from "@frak-labs/design-system/components/FieldError";
import {
    RadioGroup,
    RadioGroupItem,
} from "@frak-labs/design-system/components/RadioGroup";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useNavigate } from "@tanstack/react-router";
import { startOfDay } from "date-fns";
import { useMemo } from "react";
import { type Control, Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
    formatMoney,
    hasUncappedPercentStep,
    storedPlanReserve,
} from "@/module/campaigns/component/Creation/RewardCampaign/subscription";
import { useCampaignCurrencyGlyph } from "@/module/campaigns/hook/useCampaignCurrencyGlyph";
import { useSaveCampaign } from "@/module/campaigns/hook/useSaveCampaign";
import {
    BUDGET_TYPE_LABEL,
    type BudgetType,
    budgetTypeFromDuration,
    getCapPeriod,
} from "@/module/campaigns/utils/capPeriods";
import { DateField } from "@/module/common/component/DateField";
import { useActiveMerchantId } from "@/module/common/hook/useActiveMerchantId";
import { InputNumber } from "@/module/forms/InputNumber";
import {
    type CampaignDraft,
    campaignStore,
    getStartDate,
    isPurchaseCampaign,
    setStartDate,
} from "@/stores/campaignStore";
import { DistributionBar } from "../DistributionBar";
import { shouldShowError } from "../fieldError";
import { InfoBanner } from "../InfoBanner";
import { NumberStepper } from "../RewardCampaign/StepperField";
import { WizardFieldCard } from "../WizardFieldCard";
import { WizardStep } from "../WizardStep";
import * as styles from "./budget.css";

const FORM_ID = "campaign-budget-form";
const FRAK_COMMISSION = 0.2;

type ScheduleMode = "immediate" | "startOnly" | "range";

export type BudgetFormValues = {
    period: BudgetType;
    amount: number;
    scheduleMode?: ScheduleMode;
    startDate?: string;
    endDate?: string;
};

const PERIODS = [
    { value: "global", labelKey: "campaigns.create.budget.period.global" },
    { value: "daily", labelKey: "campaigns.create.budget.period.daily" },
    { value: "weekly", labelKey: "campaigns.create.budget.period.weekly" },
    { value: "monthly", labelKey: "campaigns.create.budget.period.monthly" },
] as const satisfies ReadonlyArray<{ value: BudgetType; labelKey: string }>;

const CAP_HINT_KEYS = {
    global: "campaigns.create.budget.cap.hint",
    daily: "campaigns.create.budget.cap.hintDaily",
    weekly: "campaigns.create.budget.cap.hintWeekly",
    monthly: "campaigns.create.budget.cap.hintMonthly",
} as const satisfies Record<BudgetType, string>;

const SCHEDULE_OPTIONS = [
    {
        value: "immediate",
        titleKey: "campaigns.create.budget.schedule.immediate.title",
        descKey: "campaigns.create.budget.schedule.immediate.description",
    },
    {
        value: "startOnly",
        titleKey: "campaigns.create.budget.schedule.startOnly.title",
        descKey: "campaigns.create.budget.schedule.startOnly.description",
    },
    {
        value: "range",
        titleKey: "campaigns.create.budget.schedule.range.title",
        descKey: "campaigns.create.budget.schedule.range.description",
    },
] as const satisfies ReadonlyArray<{
    value: ScheduleMode;
    titleKey: string;
    descKey: string;
}>;

/** Names what keeps Continue disabled: the amount first, then the schedule, then its dates. */
export function budgetContinueHintKey(values: {
    amount?: number;
    scheduleMode?: ScheduleMode;
}) {
    if (!((values.amount ?? 0) > 0)) {
        return "campaigns.create.budget.continueHint.amount";
    }
    if (!values.scheduleMode) {
        return "campaigns.create.budget.continueHint.schedule";
    }
    return "campaigns.create.budget.continueHint.dates";
}

function draftToBudgetValues(draft: CampaignDraft): BudgetFormValues {
    const budget = draft.budgetConfig[0];
    const startDate = getStartDate(draft.rule);
    const endDate = draft.expiresAt;
    let scheduleMode: ScheduleMode | undefined;
    if (endDate) scheduleMode = "range";
    else if (startDate) scheduleMode = "startOnly";
    // No dates but the step was saved (budget exists) ⇒ the user explicitly
    // chose "immediate". A never-visited draft has no budget ⇒ leave unset.
    else if (budget) scheduleMode = "immediate";

    return {
        period: budgetTypeFromDuration(budget?.durationInSeconds),
        amount: budget?.amount ?? 0,
        scheduleMode,
        startDate,
        endDate,
    };
}

function budgetValuesToDraft(
    values: BudgetFormValues,
    draft: CampaignDraft
): CampaignDraft {
    const rule = setStartDate(
        draft.rule,
        values.scheduleMode === "immediate" ? undefined : values.startDate
    );
    return {
        ...draft,
        budgetConfig: [
            {
                label: BUDGET_TYPE_LABEL[values.period],
                durationInSeconds: getCapPeriod(values.period),
                amount: values.amount,
            },
        ],
        rule,
        expiresAt: values.scheduleMode === "range" ? values.endDate : undefined,
    };
}

function BudgetPeriodField({
    control,
}: {
    control: Control<BudgetFormValues>;
}) {
    const { t } = useTranslation();
    return (
        <Controller
            control={control}
            name="period"
            render={({ field }) => (
                <RadioGroup
                    className={styles.periodRow}
                    value={field.value}
                    onValueChange={field.onChange}
                >
                    {PERIODS.map((period) => (
                        <label
                            key={period.value}
                            htmlFor={`period-${period.value}`}
                            className={styles.periodOption}
                        >
                            <RadioGroupItem
                                id={`period-${period.value}`}
                                value={period.value}
                                size="l"
                            />
                            <Text variant="body" weight="medium">
                                {t(period.labelKey)}
                            </Text>
                        </label>
                    ))}
                </RadioGroup>
            )}
        />
    );
}

function BudgetBreakdown({
    amount,
    currencyGlyph,
}: {
    amount: number;
    currencyGlyph: string;
}) {
    const { t } = useTranslation();
    const rewards = Math.round(amount * (1 - FRAK_COMMISSION) * 100) / 100;
    const commission = Math.round(amount * FRAK_COMMISSION * 100) / 100;

    return (
        <div className={styles.breakdown} data-tour="campaign-budget-breakdown">
            <DistributionBar
                rewardsLabel={t("campaigns.create.budget.cap.rewards")}
                commissionLabel={t("campaigns.create.budget.cap.commission")}
                rewardsAmount={rewards}
                commissionAmount={commission}
                suffix={currencyGlyph}
            />
        </div>
    );
}

/** Exported for unit testing (see BudgetCampaign.test.tsx). */
export function BudgetCapField({
    control,
}: {
    control: Control<BudgetFormValues>;
}) {
    const { t } = useTranslation();
    const amount = useWatch({ control, name: "amount" });
    const period = useWatch({ control, name: "period" });
    const currencyGlyph = useCampaignCurrencyGlyph();

    return (
        <div className={styles.capContent}>
            <Controller
                control={control}
                name="amount"
                rules={{
                    validate: (v) =>
                        (v ?? 0) > 0
                            ? true
                            : t("campaigns.create.budget.cap.required"),
                }}
                render={({ field, fieldState }) => {
                    const showError = shouldShowError(fieldState);
                    return (
                        <>
                            <InputNumber
                                variant="bare"
                                tone="muted"
                                error={showError}
                                spinner="hidden"
                                label={t("campaigns.create.budget.cap.label")}
                                hint={t(CAP_HINT_KEYS[period ?? "global"])}
                                rightSection={
                                    <span className={styles.capRight}>
                                        <NumberStepper
                                            value={field.value}
                                            onChange={field.onChange}
                                        />
                                        <span className={styles.capGlyph}>
                                            {currencyGlyph}
                                        </span>
                                    </span>
                                }
                                placeholder={t(
                                    "campaigns.create.budget.cap.placeholder"
                                )}
                                {...field}
                                value={field.value || ""}
                            />
                            <FieldError>
                                {showError ? fieldState.error?.message : null}
                            </FieldError>
                        </>
                    );
                }}
            />
            <BudgetBreakdown
                amount={amount ?? 0}
                currencyGlyph={currencyGlyph}
            />
        </div>
    );
}

/** One stored plan's reserve against the cap: how many new subscribers a window covers. */
export function PlanBudgetNotice({
    control,
    planReserve,
}: {
    control: Control<BudgetFormValues>;
    planReserve: number;
}) {
    const { t } = useTranslation();
    const glyph = useCampaignCurrencyGlyph();
    const amount = useWatch({ control, name: "amount" }) ?? 0;
    const period = useWatch({ control, name: "period" });
    const cost = formatMoney(planReserve, glyph);
    if (amount <= 0) return null;
    if (amount < planReserve) {
        return (
            <InfoBanner tone="error">
                {t("campaigns.create.budget.planBelowCap", {
                    cap: formatMoney(amount, glyph),
                    cost,
                })}
            </InfoBanner>
        );
    }
    return (
        <InfoBanner>
            {t("campaigns.create.budget.planCost", {
                cost,
                count: Math.floor(amount / planReserve),
                period: t(
                    `campaigns.create.budget.period.${period}`
                ).toLowerCase(),
            })}
        </InfoBanner>
    );
}

/** Warns that percentage steps of a payment with no maximum sit outside the plan cost and the reserve. */
export function UncappedPercentNotice() {
    const { t } = useTranslation();
    const uncapped = campaignStore((s) => hasUncappedPercentStep(s.draft.rule));
    if (!uncapped) return null;
    return (
        <InfoBanner>{t("campaigns.create.budget.uncappedPercent")}</InfoBanner>
    );
}

function ScheduleField({ control }: { control: Control<BudgetFormValues> }) {
    const { t } = useTranslation();
    const mode = useWatch({ control, name: "scheduleMode" });
    const startDate = useWatch({ control, name: "startDate" });
    const endDate = useWatch({ control, name: "endDate" });
    const today = startOfDay(new Date());

    const showDates = mode === "startOnly" || mode === "range";

    return (
        <Stack space="xs">
            <Controller
                control={control}
                name="scheduleMode"
                rules={{
                    required: t("campaigns.create.budget.schedule.required"),
                }}
                render={({ field, fieldState }) => {
                    const showError = shouldShowError(fieldState);
                    return (
                        <>
                            <RadioGroup
                                className={styles.scheduleRow}
                                value={field.value}
                                onValueChange={field.onChange}
                            >
                                {SCHEDULE_OPTIONS.map((option) => (
                                    <label
                                        key={option.value}
                                        htmlFor={`schedule-${option.value}`}
                                        className={styles.scheduleOption}
                                    >
                                        <RadioGroupItem
                                            id={`schedule-${option.value}`}
                                            value={option.value}
                                            size="l"
                                        />
                                        <span className={styles.scheduleMain}>
                                            <Text
                                                variant="body"
                                                weight="medium"
                                            >
                                                {t(option.titleKey)}
                                            </Text>
                                            <Text
                                                variant="bodySmall"
                                                color="secondary"
                                            >
                                                {t(option.descKey)}
                                            </Text>
                                        </span>
                                    </label>
                                ))}
                            </RadioGroup>
                            <FieldError>
                                {showError ? fieldState.error?.message : null}
                            </FieldError>
                        </>
                    );
                }}
            />

            {showDates && <div className={styles.divider} />}

            {mode === "startOnly" && (
                <Controller
                    control={control}
                    name="startDate"
                    rules={{
                        validate: (v) =>
                            Boolean(v) ||
                            t(
                                "campaigns.create.budget.schedule.startDateRequired"
                            ),
                    }}
                    render={({ field, fieldState }) => {
                        const showError = shouldShowError(fieldState);
                        return (
                            <DateField
                                value={field.value}
                                onChange={field.onChange}
                                minDate={today}
                                error={showError}
                                errorMessage={fieldState.error?.message}
                                invalidMessage={t(
                                    "campaigns.create.budget.schedule.invalidDate"
                                )}
                                ariaLabel={t(
                                    "campaigns.create.budget.schedule.startDate"
                                )}
                            />
                        );
                    }}
                />
            )}

            {mode === "range" && (
                <div className={styles.dateFields}>
                    <div className={styles.dateColumn}>
                        <Text
                            variant="bodySmall"
                            weight="medium"
                            color="secondary"
                            className={styles.dateLabel}
                        >
                            {t("campaigns.create.budget.schedule.startDate")}
                        </Text>
                        <Controller
                            control={control}
                            name="startDate"
                            rules={{
                                validate: (v) =>
                                    Boolean(v) ||
                                    t(
                                        "campaigns.create.budget.schedule.startDateRequired"
                                    ),
                                deps: ["endDate"],
                            }}
                            render={({ field, fieldState }) => {
                                const showError = shouldShowError(fieldState);
                                return (
                                    <DateField
                                        value={field.value}
                                        onChange={field.onChange}
                                        minDate={today}
                                        error={showError}
                                        errorMessage={fieldState.error?.message}
                                        invalidMessage={t(
                                            "campaigns.create.budget.schedule.invalidDate"
                                        )}
                                        maxDate={
                                            endDate
                                                ? new Date(endDate)
                                                : undefined
                                        }
                                        ariaLabel={t(
                                            "campaigns.create.budget.schedule.startDate"
                                        )}
                                    />
                                );
                            }}
                        />
                    </div>
                    <div className={styles.dateColumn}>
                        <Text
                            variant="bodySmall"
                            weight="medium"
                            color="secondary"
                            className={styles.dateLabel}
                        >
                            {t("campaigns.create.budget.schedule.endDate")}
                        </Text>
                        <Controller
                            control={control}
                            name="endDate"
                            rules={{
                                validate: (v) => {
                                    if (!v)
                                        return t(
                                            "campaigns.create.budget.schedule.endDateRequired"
                                        );
                                    if (
                                        startDate &&
                                        new Date(v).getTime() <
                                            new Date(startDate).getTime()
                                    )
                                        return t(
                                            "campaigns.create.budget.schedule.endDateInvalid"
                                        );
                                    return true;
                                },
                            }}
                            render={({ field, fieldState }) => {
                                const showError = shouldShowError(fieldState);
                                return (
                                    <DateField
                                        value={field.value}
                                        onChange={field.onChange}
                                        minDate={
                                            startDate
                                                ? new Date(startDate)
                                                : today
                                        }
                                        error={showError}
                                        errorMessage={fieldState.error?.message}
                                        invalidMessage={t(
                                            "campaigns.create.budget.schedule.invalidDate"
                                        )}
                                        ariaLabel={t(
                                            "campaigns.create.budget.schedule.endDate"
                                        )}
                                    />
                                );
                            }}
                        />
                    </div>
                </div>
            )}
        </Stack>
    );
}

export function BudgetCampaign() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const merchantId = useActiveMerchantId();
    const draft = campaignStore((s) => s.draft);
    const updateDraft = campaignStore((s) => s.updateDraft);
    const isSubscription = campaignStore(
        (s) => s.draft.rule.subscription !== undefined
    );
    const planReserve = campaignStore((s) => storedPlanReserve(s.draft.rule));
    const saveCampaign = useSaveCampaign();

    const defaultValues = useMemo(() => draftToBudgetValues(draft), [draft]);

    const form = useForm<BudgetFormValues>({
        values: defaultValues,
        mode: "onChange",
    });

    async function persist(values: BudgetFormValues) {
        const updated = budgetValuesToDraft(values, { ...draft, merchantId });
        updateDraft(() => updated);
        return saveCampaign.mutateAsync(updated);
    }

    async function onSubmit(values: BudgetFormValues) {
        const saved = await persist(values);
        // Product scoping only exists on a purchase campaign.
        navigate({
            to: isPurchaseCampaign(draft.rule)
                ? "/m/$merchantId/campaigns/draft/$campaignId/products"
                : "/m/$merchantId/campaigns/draft/$campaignId/reward",
            params: { merchantId, campaignId: saved.id },
        });
    }

    const handleSaveDraft = form.handleSubmit(persist);

    const [period, amount, scheduleMode] = useWatch({
        control: form.control,
        name: ["period", "amount", "scheduleMode"],
    });

    return (
        <WizardStep
            stepKey="budget"
            formId={FORM_ID}
            isValid={form.formState.isValid}
            save={saveCampaign}
            disabledReason={t(budgetContinueHintKey({ amount, scheduleMode }))}
            onSaveDraft={handleSaveDraft}
            onClose={() => form.reset(defaultValues)}
            hasUnsavedChanges={form.formState.isDirty}
        >
            <form id={FORM_ID} onSubmit={form.handleSubmit(onSubmit)}>
                <Stack space="l">
                    <WizardFieldCard
                        dataTour="campaign-budget-period"
                        space="xs"
                        label={t("campaigns.create.budget.period.label")}
                        description={t(
                            "campaigns.create.budget.period.description"
                        )}
                    >
                        <BudgetPeriodField control={form.control} />
                    </WizardFieldCard>

                    <WizardFieldCard dataTour="campaign-budget-amount">
                        <BudgetCapField control={form.control} />
                    </WizardFieldCard>

                    {isSubscription && (
                        <InfoBanner dataTour="campaign-budget-plan">
                            {t("campaigns.create.budget.subscriptionReserve")}
                        </InfoBanner>
                    )}
                    {isSubscription && <UncappedPercentNotice />}
                    {isSubscription && planReserve !== undefined && (
                        <PlanBudgetNotice
                            control={form.control}
                            planReserve={planReserve}
                        />
                    )}

                    <WizardFieldCard
                        dataTour="campaign-budget-schedule"
                        space="xs"
                        label={t("campaigns.create.budget.schedule.label")}
                        description={t(
                            period === "global"
                                ? "campaigns.create.budget.schedule.description"
                                : "campaigns.create.budget.schedule.descriptionRecurring"
                        )}
                    >
                        <ScheduleField control={form.control} />
                    </WizardFieldCard>
                </Stack>
            </form>
        </WizardStep>
    );
}
