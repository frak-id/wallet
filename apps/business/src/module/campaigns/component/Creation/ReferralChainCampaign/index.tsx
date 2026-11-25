import { Column } from "@frak-labs/design-system/components/Column";
import { Columns } from "@frak-labs/design-system/components/Columns";
import { FieldLabel } from "@frak-labs/design-system/components/FieldLabel";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { LegendItem } from "@frak-labs/design-system/components/LegendItem";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Switch } from "@frak-labs/design-system/components/Switch";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@frak-labs/design-system/components/Table";
import { Text } from "@frak-labs/design-system/components/Text";
import { CheckIcon, PercentIcon } from "@frak-labs/design-system/icons";
import { vars } from "@frak-labs/design-system/theme";
import { useNavigate } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { Fragment, useId, useMemo } from "react";
import { type Control, Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useCampaignCurrencyGlyph } from "@/module/campaigns/hook/useCampaignCurrencyGlyph";
import { useSaveCampaign } from "@/module/campaigns/hook/useSaveCampaign";
import { useActiveMerchantId } from "@/module/common/hook/useActiveMerchantId";
import { InputNumber } from "@/module/forms/InputNumber";
import { useTourVariant } from "@/module/onboarding/useTourVariant";
import { campaignStore } from "@/stores/campaignStore";
import { InfoBanner } from "../InfoBanner";
import { draftToRewardForm } from "../RewardCampaign/utils";
import { WizardFieldCard } from "../WizardFieldCard";
import { WizardStep } from "../WizardStep";
import * as styles from "./referralChain.css";
import {
    computeChainPreview,
    DEFAULT_PREVIEW_DEPTH,
    DEFAULT_REFERRAL_CHAIN_FORM,
    draftToReferralChainForm,
    hasReferrerReward,
    isDecreaseValid,
    isMaxDepthValid,
    isReferralChainFormValid,
    MAX_DEPERDITION_PER_LEVEL,
    MAX_REWARDED_LEVELS,
    MIN_DEPERDITION_PER_LEVEL,
    type ReferralChainFormValues,
    referralChainFormToDraft,
} from "./utils";

const FORM_ID = "campaign-referral-chain-form";

/* ---- Fields ---- */

/**
 * Numeric field: label above, hint below.
 *
 * Exported for unit testing.
 */
export function LabeledNumberField({
    control,
    name,
    label,
    hint,
    placeholder,
    rightSection,
    min,
    max,
}: {
    control: Control<ReferralChainFormValues>;
    name: "deperditionPerLevel" | "maxDepth";
    label: string;
    hint: string;
    placeholder: string;
    rightSection?: React.ReactNode;
    min?: number;
    max?: number;
}) {
    const fieldId = useId();
    return (
        <FieldLabel
            label={label}
            hint={hint}
            htmlFor={fieldId}
            reserveLabelLines={2}
            className={styles.field}
        >
            <Controller
                control={control}
                name={name}
                render={({ field }) => (
                    <InputNumber
                        variant="bare"
                        tone="muted"
                        id={fieldId}
                        aria-describedby={`${fieldId}-hint`}
                        classNameWrapper={styles.inputWrapper}
                        placeholder={placeholder}
                        rightSection={rightSection}
                        min={min}
                        max={max}
                        {...field}
                        value={field.value ?? ""}
                    />
                )}
            />
        </FieldLabel>
    );
}

/* ---- Live preview (backend-aligned conserved split) ---- */

/**
 * Chain row label: `Direct` / `Level N`. `short` selects the table copy
 * (no "ambassador").
 */
function rowLabel(t: TFunction, level: number, short = false) {
    if (short) {
        return level === 0
            ? t("campaigns.create.referralChain.preview.rowDirect")
            : t("campaigns.create.referralChain.preview.rowLevel", {
                  n: level,
              });
    }
    return level === 0
        ? t("campaigns.create.referralChain.preview.direct")
        : t("campaigns.create.referralChain.preview.level", { n: level });
}

/** Connector between chain cards: dot + 36px line + head. */
function ChainArrow({ className }: { className?: string }) {
    return (
        <svg
            className={className}
            width={6}
            height={39}
            viewBox="0 0 6 39"
            fill="none"
            aria-hidden="true"
        >
            <path
                d="M2.89 5.33C4.36 5.33 5.55 4.14 5.55 2.67C5.55 1.19 4.36 -4.19e-05 2.89 -4.2e-05C1.41 -4.2e-05 0.22 1.19 0.22 2.67C0.22 4.14 1.41 5.33 2.89 5.33ZM2.89 38.67L5.77 33.67L-3.24e-05 33.67L2.89 38.67ZM2.89 2.67L2.39 2.67L2.39 34.17L2.89 34.17L3.39 34.17L3.39 2.67L2.89 2.67Z"
                fill="currentColor"
            />
        </svg>
    );
}

function ChainPreview({
    control,
    base,
    glyph,
}: {
    control: Control<ReferralChainFormValues>;
    /** Referrer reward; `undefined` for %/tiered models. */
    base: number | undefined;
    glyph: string;
}) {
    const { t } = useTranslation();
    const decrease = Number(useWatch({ control, name: "deperditionPerLevel" }));
    const maxDepthRaw = useWatch({ control, name: "maxDepth" });

    const inRange = isDecreaseValid(decrease);
    // Outside [50,100) the distribution is broken (below 50% deeper levels
    // out-earn the direct referrer; at 100% they get nothing), so warn instead
    // of rendering a misleading preview.
    if (decrease > 0 && !inRange) {
        return (
            <InfoBanner tone="error">
                {t("campaigns.create.referralChain.decrease.outOfRange", {
                    min: MIN_DEPERDITION_PER_LEVEL,
                    max: MAX_DEPERDITION_PER_LEVEL,
                })}
            </InfoBanner>
        );
    }
    if (!inRange) return null;

    const depth = Math.min(
        Number(maxDepthRaw) || DEFAULT_PREVIEW_DEPTH,
        MAX_REWARDED_LEVELS
    );
    const rows = computeChainPreview(base ?? 0, decrease, depth);
    const hasAmounts = base !== undefined;
    const value = (amount: number, share: number) =>
        hasAmounts ? `${amount.toFixed(2)} ${glyph}` : `${share}%`;

    const directShare = rows[0]?.share ?? 0;
    const chainShare = 100 - directShare;

    return (
        <Stack space="m">
            <div className={styles.schemaBox}>
                <Text
                    variant="body"
                    weight="medium"
                    className={styles.schemaHeader}
                >
                    {t("campaigns.create.referralChain.preview.title")}
                </Text>
                <Stack space="none" align="center">
                    <div className={styles.purchaseCard}>
                        <Inline space="xs" alignY="center">
                            <Text
                                variant="bodySmall"
                                weight="medium"
                                className={styles.successText}
                            >
                                {t(
                                    "campaigns.create.referralChain.preview.purchase"
                                )}
                            </Text>
                            <CheckIcon
                                width={24}
                                height={24}
                                className={styles.successText}
                            />
                        </Inline>
                    </div>
                    {rows.map((row) => {
                        const isDirect = row.level === 0;
                        return (
                            <Fragment key={row.level}>
                                <ChainArrow
                                    className={
                                        isDirect
                                            ? styles.arrowSuccess
                                            : styles.arrowWarning
                                    }
                                />
                                <div
                                    className={
                                        isDirect
                                            ? styles.cardSuccess
                                            : styles.cardWarning
                                    }
                                >
                                    <Text
                                        variant="bodySmall"
                                        weight="medium"
                                        color="secondary"
                                    >
                                        {rowLabel(t, row.level)}
                                    </Text>
                                    <Text
                                        variant="caption"
                                        weight="medium"
                                        className={
                                            isDirect
                                                ? styles.successText
                                                : styles.warningText
                                        }
                                    >
                                        {value(row.amount, row.share)}
                                    </Text>
                                </div>
                            </Fragment>
                        );
                    })}
                </Stack>
                <Text
                    variant="caption"
                    color="secondary"
                    className={styles.schemaHeader}
                >
                    {t("campaigns.create.referralChain.preview.caption")}
                </Text>
            </div>

            <Stack space="s" className={styles.legendGroup}>
                <div className={styles.splitBar}>
                    <span
                        className={styles.splitSuccess}
                        style={{ width: `${directShare}%` }}
                    />
                    <span
                        className={styles.splitWarning}
                        style={{ width: `${chainShare}%` }}
                    />
                </div>
                <Inline space="xl" alignY="center">
                    <LegendItem swatchColor={vars.text.success}>
                        {t(
                            "campaigns.create.referralChain.preview.directReward"
                        )}
                    </LegendItem>
                    <LegendItem swatchColor={vars.text.warning}>
                        {t(
                            "campaigns.create.referralChain.preview.chainReward"
                        )}
                    </LegendItem>
                </Inline>
            </Stack>

            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>
                            {t(
                                "campaigns.create.referralChain.preview.tableLevel"
                            )}
                        </TableHead>
                        <TableHead align="right">
                            {t(
                                "campaigns.create.referralChain.preview.tableAmount"
                            )}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.level}>
                            <TableCell>
                                {rowLabel(t, row.level, true)}
                            </TableCell>
                            <TableCell align="right">
                                <span
                                    className={
                                        row.level === 0
                                            ? styles.amountSuccess
                                            : styles.amountWarning
                                    }
                                >
                                    {value(row.amount, row.share)}
                                </span>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Stack>
    );
}

/** Why Continue is disabled on this step; `undefined` when it isn't. */
function chainDisabledReason(
    t: TFunction,
    hasReferrer: boolean,
    values: {
        enabled?: boolean;
        deperditionPerLevel?: number | "";
        maxDepth?: number | "";
    }
): string | undefined {
    if (!values.enabled) return undefined;
    if (!hasReferrer) return t("campaigns.create.referralChain.noReferrer");
    const decrease =
        values.deperditionPerLevel ??
        DEFAULT_REFERRAL_CHAIN_FORM.deperditionPerLevel;
    if (!isDecreaseValid(decrease)) {
        return t("campaigns.create.referralChain.disabledReason.decrease", {
            min: MIN_DEPERDITION_PER_LEVEL,
            max: MAX_DEPERDITION_PER_LEVEL,
        });
    }
    if (!isMaxDepthValid(values.maxDepth)) {
        return t("campaigns.create.referralChain.disabledReason.levels", {
            max: MAX_REWARDED_LEVELS,
        });
    }
    return undefined;
}

export function ReferralChainCampaign() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const merchantId = useActiveMerchantId();
    const draft = campaignStore((s) => s.draft);
    const updateDraft = campaignStore((s) => s.updateDraft);
    const saveCampaign = useSaveCampaign();
    const glyph = useCampaignCurrencyGlyph();

    const defaultValues = useMemo(
        () => draftToReferralChainForm(draft),
        [draft]
    );
    const form = useForm<ReferralChainFormValues>({
        values: defaultValues,
        mode: "onChange",
    });

    const enabled = useWatch({ control: form.control, name: "enabled" });
    const watched = useWatch({ control: form.control });
    const isValid = isReferralChainFormValid(
        {
            ...DEFAULT_REFERRAL_CHAIN_FORM,
            ...watched,
        } as ReferralChainFormValues,
        draft
    );

    const hasReferrer = hasReferrerReward(draft);
    useTourVariant(
        "referralChain",
        enabled && hasReferrer ? "enabled" : undefined
    );
    const isSubscription = draft.rule.subscription !== undefined;
    const disabledReason = chainDisabledReason(t, hasReferrer, watched);
    const rewardForm = draftToRewardForm(draft);
    const rewardBase =
        rewardForm.model === "fixed" ? rewardForm.ambassadorAmount : undefined;

    async function persist(values: ReferralChainFormValues) {
        const updated = referralChainFormToDraft(values, draft);
        updateDraft(() => updated);
        return saveCampaign.mutateAsync(updated);
    }

    async function onSubmit(values: ReferralChainFormValues) {
        const saved = await persist(values);
        navigate({
            to: "/m/$merchantId/campaigns/draft/$campaignId/validation",
            params: { merchantId, campaignId: saved.id },
        });
    }

    const handleSaveDraft = form.handleSubmit(persist);

    return (
        <WizardStep
            stepKey="referralChain"
            formId={FORM_ID}
            isValid={isValid}
            save={saveCampaign}
            disabledReason={disabledReason}
            onSaveDraft={handleSaveDraft}
            onClose={() => form.reset(defaultValues)}
            hasUnsavedChanges={form.formState.isDirty}
        >
            <form id={FORM_ID} onSubmit={form.handleSubmit(onSubmit)}>
                <Stack space="l">
                    <Inline
                        space="m"
                        padding="m"
                        align="space-between"
                        alignY="top"
                        fill
                        className={styles.toggleCell}
                        data-tour="campaign-chain-toggle"
                    >
                        <Stack space="xxs" className={styles.toggleMain}>
                            <Text variant="body" weight="medium">
                                {t(
                                    "campaigns.create.referralChain.enable.title"
                                )}
                            </Text>
                            <Text variant="bodySmall" color="secondary">
                                {t(
                                    "campaigns.create.referralChain.enable.description"
                                )}
                            </Text>
                            <Text variant="bodySmall" color="secondary">
                                {t(
                                    "campaigns.create.referralChain.enable.noExtraCost"
                                )}
                            </Text>
                        </Stack>
                        <Controller
                            control={form.control}
                            name="enabled"
                            render={({ field }) => (
                                <Switch
                                    checked={field.value ?? false}
                                    onCheckedChange={field.onChange}
                                    disabled={!hasReferrer || isSubscription}
                                />
                            )}
                        />
                    </Inline>

                    {isSubscription && (
                        <InfoBanner>
                            {t("campaigns.create.referralChain.subscription")}
                        </InfoBanner>
                    )}

                    {!hasReferrer && !isSubscription && (
                        <InfoBanner>
                            {t("campaigns.create.referralChain.noReferrer")}
                        </InfoBanner>
                    )}

                    {enabled && hasReferrer && (
                        <WizardFieldCard
                            space="m"
                            label={t(
                                "campaigns.create.referralChain.model.label"
                            )}
                            description={t(
                                "campaigns.create.referralChain.model.description"
                            )}
                        >
                            <Stack space="m">
                                <Columns space="m" alignY="top">
                                    <Column width="1/2">
                                        <div data-tour="campaign-chain-share">
                                            <LabeledNumberField
                                                control={form.control}
                                                name="deperditionPerLevel"
                                                label={t(
                                                    "campaigns.create.referralChain.decrease.label"
                                                )}
                                                hint={t(
                                                    "campaigns.create.referralChain.decrease.hint",
                                                    {
                                                        min: MIN_DEPERDITION_PER_LEVEL,
                                                        max: MAX_DEPERDITION_PER_LEVEL,
                                                    }
                                                )}
                                                placeholder={t(
                                                    "campaigns.create.referralChain.decrease.placeholder"
                                                )}
                                                min={MIN_DEPERDITION_PER_LEVEL}
                                                rightSection={
                                                    <PercentIcon
                                                        width={24}
                                                        height={24}
                                                        className={
                                                            styles.unitIcon
                                                        }
                                                    />
                                                }
                                            />
                                        </div>
                                    </Column>
                                    <Column width="1/2">
                                        <div data-tour="campaign-chain-levels">
                                            <LabeledNumberField
                                                control={form.control}
                                                name="maxDepth"
                                                label={t(
                                                    "campaigns.create.referralChain.maxLevels.label"
                                                )}
                                                hint={t(
                                                    "campaigns.create.referralChain.maxLevels.hint",
                                                    { max: MAX_REWARDED_LEVELS }
                                                )}
                                                placeholder={t(
                                                    "campaigns.create.referralChain.maxLevels.placeholder"
                                                )}
                                                max={MAX_REWARDED_LEVELS}
                                            />
                                        </div>
                                    </Column>
                                </Columns>

                                <div data-tour="campaign-chain-preview">
                                    <ChainPreview
                                        control={form.control}
                                        base={rewardBase}
                                        glyph={glyph}
                                    />
                                </div>
                            </Stack>
                        </WizardFieldCard>
                    )}
                </Stack>
            </form>
        </WizardStep>
    );
}
