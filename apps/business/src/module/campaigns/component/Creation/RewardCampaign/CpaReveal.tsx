import { roundTo } from "@frak-labs/app-essentials";
import { FieldError } from "@frak-labs/design-system/components/FieldError";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useMemo } from "react";
import {
    type Control,
    Controller,
    type UseFormSetValue,
    useWatch,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { campaignStore, isPurchaseCampaign } from "@/stores/campaignStore";
import { DistributionBar } from "../DistributionBar";
import {
    FRAK_COMMISSION_PERCENT,
    recalcCpaFromSplit,
    recalcSplitOnCpaChange,
    recommendedSplit,
    splitTargetCpa,
} from "./cpa";
import { useCurrencyGlyph } from "./currencyGlyph";
import { RecoBar, RevealHeader, TriggeredRow } from "./RevealParts";
import * as styles from "./reward.css";
import {
    type NumericFieldName,
    StepperField,
    type UnitKind,
} from "./StepperField";
import { type RewardFormValues, supportsMatchedBasis } from "./utils";

export function RecipientBox({
    control,
    name,
    label,
    unit,
    placeholder,
    hint,
    error,
    step,
    onChangeExtra,
}: {
    control: Control<RewardFormValues>;
    name: NumericFieldName;
    label: string;
    unit: UnitKind;
    placeholder: string;
    /** Omitted (e.g. while the input is empty) ⇒ no hint line is rendered. */
    hint?: string;
    /** Tint the input red when the split is invalid. */
    error?: boolean;
    /** Native input `step` (e.g. `0.01` to allow 2-decimal entry). */
    step?: number | string;
    /** Runs after the field update (e.g. to re-derive the Target CPA). */
    onChangeExtra?: (next: number | "") => void;
}) {
    return (
        <div className={styles.recipientBox}>
            <Controller
                control={control}
                name={name}
                render={({ field }) => (
                    <StepperField
                        field={{
                            ...field,
                            onChange: (next) => {
                                field.onChange(next);
                                onChangeExtra?.(next as number | "");
                            },
                        }}
                        unit={unit}
                        tone="elevated"
                        error={error}
                        step={step}
                        placeholder={placeholder}
                        label={label}
                        hint={hint}
                    />
                )}
            />
        </div>
    );
}

const EXAMPLE_ORDER_TOTAL = 100;

/** One concrete line: what the two people get for a sample order. */
export function RewardExample({
    unit,
    ambassador,
    referee,
    glyph,
}: {
    unit: UnitKind;
    ambassador: number;
    referee: number;
    glyph: string;
}) {
    const { t } = useTranslation();
    const money = (value: number) => `${roundTo(value)}${glyph}`;
    return (
        <Text variant="caption" color="primary">
            {unit === "percent"
                ? t("campaigns.create.reward.cpa.examplePercentage", {
                      total: money(EXAMPLE_ORDER_TOTAL),
                      ambassador: money(
                          (EXAMPLE_ORDER_TOTAL * ambassador) / 100
                      ),
                      referee: money((EXAMPLE_ORDER_TOTAL * referee) / 100),
                  })
                : t("campaigns.create.reward.cpa.exampleFixed", {
                      ambassador: money(ambassador),
                      referee: money(referee),
                  })}
        </Text>
    );
}

/** The worked example and the once-per-order note, for a reward paid per order. */
function PerOrderNotes({
    control,
    unit,
    ambassador,
    referee,
    hasPool,
}: {
    control: Control<RewardFormValues>;
    unit: UnitKind;
    ambassador: number;
    referee: number;
    hasPool: boolean;
}) {
    const { t } = useTranslation();
    const glyph = useCurrencyGlyph();
    const basis = useWatch({ control, name: "rewardBasis" });
    const isScoped = campaignStore((s) => supportsMatchedBasis(s.draft));
    // A percentage on matched items is not a share of the order total.
    const showExample =
        ambassador > 0 &&
        referee > 0 &&
        !(unit === "percent" && basis === "matchedItems");
    return (
        <>
            {showExample && (
                <RewardExample
                    unit={unit}
                    ambassador={ambassador}
                    referee={referee}
                    glyph={glyph}
                />
            )}
            {unit === "amount" && isScoped && hasPool && (
                <Text variant="caption" color="tertiary">
                    {t("campaigns.create.reward.fixed.perOrderHint")}
                </Text>
            )}
        </>
    );
}

// Cleared inputs become "" (not 0); coerce so the empty checks hold.
const num = (v: number | string | undefined) => (typeof v === "number" ? v : 0);

export type CpaSplitProps = {
    control: Control<RewardFormValues>;
    setValue: UseFormSetValue<RewardFormValues>;
    unit: "amount" | "percent";
    cpaName: NumericFieldName;
    ambName: NumericFieldName;
    refName: NumericFieldName;
    cpaLabel: string;
    cpaPlaceholder: string;
    ambPlaceholder: string;
    refPlaceholder: string;
    /** Hint under each recipient input, given its share of the pool. */
    recipientHint: (poolPercent: number) => string;
    /** Show the hint even while the input is empty (the % model's static hint). */
    hintWhenEmpty?: boolean;
    /** A subscription plan period: priced per reward, so no per-order wording. */
    perReward?: boolean;
};

/**
 * The Target CPA input, its 80/20 distribution bar with Frak's commission, a
 * gated reco bar, and the Ambassador/Referee split inputs. Shared by every
 * Fixed and % reward, one-shot or per subscription period.
 */
export function CpaSplit({
    control,
    setValue,
    unit,
    cpaName,
    ambName,
    refName,
    cpaLabel,
    cpaPlaceholder,
    ambPlaceholder,
    refPlaceholder,
    recipientHint,
    hintWhenEmpty = false,
    perReward = false,
}: CpaSplitProps) {
    const { t } = useTranslation();
    const cpa = num(useWatch({ control, name: cpaName }));
    const ambassador = num(useWatch({ control, name: ambName }));
    const referee = num(useWatch({ control, name: refName }));
    const isPurchase = campaignStore((s) => isPurchaseCampaign(s.draft.rule));
    const perOrder = isPurchase && !perReward;
    const { rewardsPool, frakCommission } = splitTargetCpa(cpa);
    const hasPool = rewardsPool > 0;
    const glyph = useCurrencyGlyph();
    const suffix = unit === "amount" ? glyph : "%";

    // Reco shows only while no split has been configured yet.
    const showReco = hasPool && ambassador === 0 && referee === 0;

    // The split must allocate the whole pool; flag any over/under allocation.
    const splitSum = ambassador + referee;
    const splitMismatch =
        hasPool && splitSum > 0 && Math.abs(splitSum - rewardsPool) >= 0.01;

    const cpaTooHigh = unit === "percent" && cpa > 100;

    const poolPercent = (value: number) =>
        hasPool ? Math.round((value / rewardsPool) * 100) : 0;

    function applyReco() {
        const reco = recommendedSplit(cpa);
        setValue(ambName, reco.ambassador, { shouldValidate: true });
        setValue(refName, reco.referee, { shouldValidate: true });
    }

    // Editing a recipient reward makes the split the source of truth: re-derive
    // the Target CPA (pool ÷ rewards-share, to the cent) so the two stay in sync.
    function syncCpaFromSplit(nextAmbassador: number, nextReferee: number) {
        setValue(cpaName, recalcCpaFromSplit(nextAmbassador, nextReferee), {
            shouldValidate: true,
        });
    }

    return (
        <Stack space="m">
            <div data-tour="campaign-reward-cost">
                <Controller
                    control={control}
                    name={cpaName}
                    render={({ field }) => (
                        <StepperField
                            field={{
                                ...field,
                                // Changing the Target CPA changes the pool. If
                                // the split is still the untouched reco, keep it
                                // in sync by recomputing it for the new CPA. If
                                // the user edited the amounts, leave them — the
                                // mismatch warning + Continue gating flag it.
                                onChange: (next) => {
                                    field.onChange(next);
                                    const reco = recalcSplitOnCpaChange({
                                        prevCpa: cpa,
                                        nextCpa: num(next),
                                        ambassador,
                                        referee,
                                    });
                                    if (reco) {
                                        setValue(ambName, reco.ambassador, {
                                            shouldValidate: true,
                                        });
                                        setValue(refName, reco.referee, {
                                            shouldValidate: true,
                                        });
                                    }
                                },
                            }}
                            unit={unit}
                            step={0.01}
                            placeholder={cpaPlaceholder}
                            label={cpaLabel}
                            hint={t(
                                perOrder
                                    ? "campaigns.create.reward.cpa.hint"
                                    : "campaigns.create.reward.cpa.hintReward",
                                { percent: FRAK_COMMISSION_PERCENT }
                            )}
                        />
                    )}
                />
            </div>

            <div
                className={styles.distributionGap}
                data-tour="campaign-reward-split"
            >
                <DistributionBar
                    rewardsLabel={t(
                        "campaigns.create.reward.cpa.rewardsDistributed"
                    )}
                    commissionLabel={t(
                        "campaigns.create.reward.cpa.frakCommission"
                    )}
                    rewardsAmount={rewardsPool}
                    commissionAmount={frakCommission}
                    suffix={suffix}
                />
            </div>

            {showReco && <RecoBar onApply={applyReco} />}

            {hasPool && (
                <div className={styles.recipientGrid}>
                    <RecipientBox
                        control={control}
                        name={ambName}
                        label={t(
                            "campaigns.create.reward.recipient.ambassadorReward"
                        )}
                        unit={unit}
                        step={0.01}
                        placeholder={ambPlaceholder}
                        error={splitMismatch}
                        onChangeExtra={(next) =>
                            syncCpaFromSplit(num(next), referee)
                        }
                        hint={
                            hintWhenEmpty || ambassador > 0
                                ? recipientHint(poolPercent(ambassador))
                                : undefined
                        }
                    />
                    <RecipientBox
                        control={control}
                        name={refName}
                        label={t(
                            "campaigns.create.reward.recipient.refereeReward"
                        )}
                        unit={unit}
                        step={0.01}
                        placeholder={refPlaceholder}
                        error={splitMismatch}
                        onChangeExtra={(next) =>
                            syncCpaFromSplit(ambassador, num(next))
                        }
                        hint={
                            hintWhenEmpty || referee > 0
                                ? recipientHint(poolPercent(referee))
                                : undefined
                        }
                    />
                </div>
            )}

            {perOrder && (
                <PerOrderNotes
                    control={control}
                    unit={unit}
                    ambassador={ambassador}
                    referee={referee}
                    hasPool={hasPool}
                />
            )}

            {cpaTooHigh && (
                <FieldError>
                    {t("campaigns.create.reward.percentage.tooHigh")}
                </FieldError>
            )}

            {splitMismatch && (
                <FieldError>
                    {t("campaigns.create.reward.cpa.splitMismatch", {
                        amount: `${rewardsPool}${suffix}`,
                    })}
                </FieldError>
            )}
        </Stack>
    );
}

/** The one-shot Fixed (€) and % reward: the shared split under the reveal header. */
export function CpaReveal(props: CpaSplitProps) {
    return (
        <Stack space="m">
            <RevealHeader />
            <CpaSplit {...props} />
            <TriggeredRow />
        </Stack>
    );
}

/** Props of the Fixed (€) model's split, wherever its fields live. */
export function useFixedSplitLabels() {
    const { t } = useTranslation();
    const isPurchase = campaignStore((s) => isPurchaseCampaign(s.draft.rule));
    return useMemo(
        () => ({
            cpaLabel: t(
                isPurchase
                    ? "campaigns.create.reward.fixed.cpaLabel"
                    : "campaigns.create.reward.fixed.cpaLabelReward"
            ),
            cpaPlaceholder: t("campaigns.create.reward.fixed.cpaPlaceholder"),
            ambPlaceholder: t(
                "campaigns.create.reward.recipient.ambassadorPlaceholder"
            ),
            refPlaceholder: t(
                "campaigns.create.reward.recipient.refereePlaceholder"
            ),
            recipientHint: (percent: number) =>
                t("campaigns.create.reward.fixed.percentOfPool", { percent }),
        }),
        [t, isPurchase]
    );
}

/** Props of the % model's split; `recipientHint` overrides the per-payment hint. */
export function usePercentSplitLabels(recipientHint?: string) {
    const { t } = useTranslation();
    const hint =
        recipientHint ?? t("campaigns.create.reward.percentage.recipientHint");
    return useMemo(
        () => ({
            cpaLabel: t("campaigns.create.reward.percentage.cpaLabel"),
            cpaPlaceholder: t(
                "campaigns.create.reward.percentage.cpaPlaceholder"
            ),
            ambPlaceholder: t(
                "campaigns.create.reward.recipient.ambassadorPlaceholder"
            ),
            refPlaceholder: t(
                "campaigns.create.reward.recipient.refereePlaceholder"
            ),
            recipientHint: () => hint,
            hintWhenEmpty: true,
        }),
        [t, hint]
    );
}

export function FixedReveal({
    control,
    setValue,
}: {
    control: Control<RewardFormValues>;
    setValue: UseFormSetValue<RewardFormValues>;
}) {
    return (
        <CpaReveal
            control={control}
            setValue={setValue}
            unit="amount"
            cpaName="targetCpa"
            ambName="ambassadorAmount"
            refName="refereeAmount"
            {...useFixedSplitLabels()}
        />
    );
}

export function PercentageReveal({
    control,
    setValue,
}: {
    control: Control<RewardFormValues>;
    setValue: UseFormSetValue<RewardFormValues>;
}) {
    return (
        <CpaReveal
            control={control}
            setValue={setValue}
            unit="percent"
            cpaName="targetCpaPercent"
            ambName="ambassadorPercent"
            refName="refereePercent"
            {...usePercentSplitLabels()}
        />
    );
}
