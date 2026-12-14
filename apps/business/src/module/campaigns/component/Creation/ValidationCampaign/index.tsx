import { Box } from "@frak-labs/design-system/components/Box";
import { Card } from "@frak-labs/design-system/components/Card";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { BankIcon, CalendarIcon } from "@frak-labs/design-system/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
    isSubscriptionProviderRequired,
    subscriptionProviderRequiredError,
} from "@/module/campaigns/api/campaignApi";
import {
    editableScopeCondition,
    isAdvancedScope,
} from "@/module/campaigns/component/Creation/ProductsCampaign/utils";
import { DEFAULT_PREVIEW_DEPTH } from "@/module/campaigns/component/Creation/ReferralChainCampaign/utils";
import { splitTargetCpa } from "@/module/campaigns/component/Creation/RewardCampaign/cpa";
import { draftToRewardForm } from "@/module/campaigns/component/Creation/RewardCampaign/utils";
import { WizardStep } from "@/module/campaigns/component/Creation/WizardStep";
import { useCampaignCurrencyGlyph } from "@/module/campaigns/hook/useCampaignCurrencyGlyph";
import { useSaveCampaign } from "@/module/campaigns/hook/useSaveCampaign";
import { useStatusTransition } from "@/module/campaigns/hook/useStatusTransition";
import { campaignsQueryKey } from "@/module/campaigns/queries/queryKeys";
import { getCapPeriod } from "@/module/campaigns/utils/capPeriods";
import { useIsDemoMode } from "@/module/common/atoms/demoMode";
import {
    DetailRow,
    DetailValue,
    DetailValueWithHint,
} from "@/module/common/component/DetailRow";
import { useActiveMerchantId } from "@/module/common/hook/useActiveMerchantId";
import { getCountryName } from "@/module/common/utils/countries";
import { formatDate } from "@/module/common/utils/formatDate";
import { useMerchant } from "@/module/merchant/hook/useMerchant";
import { merchantQueryOptions } from "@/module/merchant/queries/queryOptions";
import {
    type CampaignDraft,
    campaignStore,
    getChaining,
    getMinPurchaseAmount,
    getReferralOnly,
    getStartDate,
    isPurchaseCampaign,
} from "@/stores/campaignStore";
import { InfoBanner } from "../InfoBanner";
import { CampaignLaunched } from "./CampaignLaunched";
import { SubscriptionRewardRows } from "./SubscriptionRewardRows";

const FORM_ID = "campaign-validation-form";
const EMPTY = "—";

export function ValidationCampaign() {
    const { t } = useTranslation();
    const isDemoMode = useIsDemoMode();
    const queryClient = useQueryClient();

    const draft = campaignStore((s) => s.draft);
    const isSuccess = campaignStore((s) => s.isSuccess);
    const setSuccess = campaignStore((s) => s.setSuccess);

    const saveCampaign = useSaveCampaign();
    const { mutateAsync: publishCampaign } = useStatusTransition();

    const {
        mutate: publish,
        isPending,
        isError,
        error,
    } = useMutation({
        mutationKey: ["campaign", "save-publish"],
        mutationFn: async () => {
            if (isDemoMode) {
                await new Promise((r) => setTimeout(r, 1000));
                return;
            }
            const saved = await saveCampaign.mutateAsync(draft);
            if (!saved?.id) throw new Error("Failed to save campaign");
            if (draft.rule.subscription) {
                const merchant = await queryClient.fetchQuery({
                    ...merchantQueryOptions(draft.merchantId, isDemoMode),
                    staleTime: 0,
                });
                if (!merchant.subscriptionProvider) {
                    throw subscriptionProviderRequiredError();
                }
            }
            await publishCampaign({
                merchantId: draft.merchantId,
                campaignId: saved.id,
                action: "publish",
            });
        },
        onSuccess: async () => {
            setSuccess(true);
            await queryClient.invalidateQueries({
                queryKey: campaignsQueryKey(),
            });
        },
    });

    if (isSuccess) {
        return <CampaignLaunched />;
    }

    const isLoading = isPending || saveCampaign.isPending;

    return (
        <WizardStep
            stepKey="validation"
            formId={FORM_ID}
            isValid
            isPending={isLoading}
            onSaveDraft={() => saveCampaign.mutate(draft)}
        >
            <form
                id={FORM_ID}
                onSubmit={(e) => {
                    e.preventDefault();
                    publish();
                }}
            >
                <Stack space="m">
                    {isError && (
                        <InfoBanner tone="error">
                            {t(
                                isSubscriptionProviderRequired(error)
                                    ? "campaigns.create.validation.providerRequired"
                                    : "campaigns.create.validation.publishError"
                            )}
                        </InfoBanner>
                    )}
                    <Card
                        radius="m"
                        variant="elevated"
                        padding="none"
                        data-tour="campaign-summary"
                    >
                        <Box paddingX="m">
                            <DetailRows draft={draft} />
                        </Box>
                    </Card>
                    <Text variant="bodySmall" color="secondary">
                        {t("campaigns.create.validation.publishNote")}
                    </Text>
                </Stack>
            </form>
        </WizardStep>
    );
}

function DetailRows({ draft }: { draft: CampaignDraft }) {
    const { t } = useTranslation();
    const currencyGlyph = useCampaignCurrencyGlyph();
    const reward = useMemo(() => draftToRewardForm(draft), [draft]);
    const merchantId = useActiveMerchantId();
    const { data: merchant } = useMerchant({ merchantId });

    const goal = draft.metadata.goal;
    const territories = draft.metadata.territories ?? [];
    const specialCategories = draft.metadata.specialCategories ?? [];
    const startDate = formatIso(getStartDate(draft.rule));
    const endDate = formatIso(draft.expiresAt);
    const trigger = draft.rule.trigger;
    const isPurchase = isPurchaseCampaign(draft.rule);

    const budget = draft.budgetConfig[0];
    const amount = budget?.amount ?? 0;
    const period = budgetPeriodKey(budget?.durationInSeconds);
    const { rewardsPool, frakCommission } = splitTargetCpa(amount);

    const scheduleText = `${
        startDate ?? t("campaigns.create.validation.startImmediately")
    } · ${endDate ?? t("campaigns.create.validation.noEndDate")}`;

    return (
        <>
            <DetailRow label={t("campaigns.create.validation.campaignTitle")}>
                <DetailValue>{draft.name}</DetailValue>
            </DetailRow>

            {merchant?.domain && (
                <DetailRow label={t("campaigns.create.validation.store")}>
                    <DetailValue>{merchant.domain}</DetailValue>
                </DetailRow>
            )}

            <DetailRow label={t("campaigns.create.validation.goal")}>
                {goal ? (
                    <DetailValue>
                        {t(
                            `campaigns.create.goals.options.${goal}.title` as "campaigns.create.goals.options.sales.title"
                        )}
                    </DetailValue>
                ) : (
                    <DetailValue muted>{EMPTY}</DetailValue>
                )}
            </DetailRow>

            <DetailRow label={t("campaigns.create.validation.territories")}>
                {territories.length > 0 ? (
                    <DetailValue>
                        {territories.map(getCountryName).join(", ")}
                    </DetailValue>
                ) : (
                    <DetailValue muted>{EMPTY}</DetailValue>
                )}
            </DetailRow>

            <DetailRow
                label={t("campaigns.create.validation.specialCategories")}
            >
                {specialCategories.length > 0 ? (
                    <DetailValue>
                        {specialCategories
                            .map((category) =>
                                t(
                                    `campaigns.create.territory.special.options.${category}.title` as "campaigns.create.territory.special.options.credit.title"
                                )
                            )
                            .join(", ")}
                    </DetailValue>
                ) : (
                    <DetailValue muted>{EMPTY}</DetailValue>
                )}
            </DetailRow>

            <DetailRow label={t("campaigns.create.validation.schedule")}>
                <Inline space="xxs" alignY="center">
                    <CalendarIcon width={16} height={16} />
                    <DetailValue>{scheduleText}</DetailValue>
                </Inline>
            </DetailRow>

            <TriggerRow
                trigger={trigger}
                isSubscription={reward.subscription}
            />

            {isPurchase && <ProductScopeRow draft={draft} />}

            <DetailRow label={t("campaigns.create.validation.budgetPeriod")}>
                <DetailValue>
                    {t(`campaigns.create.budget.period.${period}`)}
                </DetailValue>
            </DetailRow>

            <DetailRow
                label={t("campaigns.create.validation.budgetAmount")}
                tall
            >
                <Stack space="xxs" align="right">
                    <Inline space="xxs" alignY="center">
                        <BankIcon width={16} height={16} />
                        <DetailValue>{`${amount} ${currencyGlyph}`}</DetailValue>
                    </Inline>
                    <Text variant="caption" weight="medium" color="tertiary">
                        {t("campaigns.create.validation.budgetBreakdown", {
                            distributed: rewardsPool,
                            frak: frakCommission,
                            currency: currencyGlyph,
                        })}
                    </Text>
                </Stack>
            </DetailRow>

            <RewardRows
                reward={reward}
                currencyGlyph={currencyGlyph}
                isPurchase={isPurchase}
            />

            {/* Basis only exists for computed rewards on a scoped campaign. */}
            {draft.rule.productScope &&
                !reward.subscription &&
                reward.model !== "fixed" && (
                    <DetailRow
                        label={t("campaigns.create.validation.rewardBasis")}
                    >
                        <DetailValue>
                            {t(
                                `campaigns.create.reward.basis.${reward.rewardBasis}.title` as "campaigns.create.reward.basis.basket.title"
                            )}
                        </DetailValue>
                    </DetailRow>
                )}

            <ConditionRows
                draft={draft}
                reward={reward}
                currencyGlyph={currencyGlyph}
                isPurchase={isPurchase}
            />
        </>
    );
}

/** The rewarded action; a plan starts on the first payment of a subscription. */
function TriggerRow({
    trigger,
    isSubscription,
}: {
    trigger: CampaignDraft["rule"]["trigger"] | undefined;
    isSubscription: boolean;
}) {
    const { t } = useTranslation();
    const label = t("campaigns.create.validation.trigger");
    if (isSubscription) {
        return (
            <DetailRow label={label} tall>
                <DetailValueWithHint
                    hint={t(
                        "campaigns.create.validation.subscription.triggerHint"
                    )}
                >
                    {t("campaigns.create.reward.trigger.subscription")}
                </DetailValueWithHint>
            </DetailRow>
        );
    }
    return (
        <DetailRow label={label}>
            {trigger ? (
                <DetailValue>
                    {t(`campaigns.create.reward.trigger.${trigger}`)}
                </DetailValue>
            ) : (
                <DetailValue muted>{EMPTY}</DetailValue>
            )}
        </DetailRow>
    );
}

/** Who qualifies, minimum order, payout delay and multi-level settings. */
function ConditionRows({
    draft,
    reward,
    currencyGlyph,
    isPurchase,
}: {
    draft: CampaignDraft;
    reward: ReturnType<typeof draftToRewardForm>;
    currencyGlyph: string;
    isPurchase: boolean;
}) {
    const { t } = useTranslation();
    const minPurchase = getMinPurchaseAmount(draft.rule);
    const chaining = getChaining(draft.rule);

    return (
        <>
            <DetailRow label={t("campaigns.create.validation.whoQualifies")}>
                <DetailValue>
                    {getReferralOnly(draft.rule)
                        ? t("campaigns.create.validation.on")
                        : t("campaigns.create.validation.off")}
                </DetailValue>
            </DetailRow>

            {isPurchase && reward.model !== "tiered" && (
                <DetailRow
                    label={t(
                        reward.subscription
                            ? "campaigns.create.validation.subscription.minPurchase"
                            : "campaigns.create.validation.minPurchase"
                    )}
                >
                    <DetailValue>
                        {minPurchase > 0
                            ? `${minPurchase} ${currencyGlyph}`
                            : t("campaigns.create.validation.minPurchaseNone")}
                    </DetailValue>
                </DetailRow>
            )}

            {reward.excludeSubscriptions && (
                <DetailRow
                    label={t("campaigns.create.validation.subscriptionOrders")}
                >
                    <DetailValue>
                        {t(
                            "campaigns.create.validation.subscriptionOrdersExcluded"
                        )}
                    </DetailValue>
                </DetailRow>
            )}

            {isPurchase && (
                <DetailRow
                    label={t("campaigns.create.validation.rewardLockup")}
                >
                    {reward.lockupDays ? (
                        <DetailValue>
                            {t(
                                reward.subscription
                                    ? "campaigns.create.validation.subscription.lockupValue"
                                    : "campaigns.create.validation.lockupValue",
                                { count: Number(reward.lockupDays) }
                            )}
                        </DetailValue>
                    ) : (
                        <DetailValue>
                            {t("campaigns.create.validation.lockupNone")}
                        </DetailValue>
                    )}
                </DetailRow>
            )}

            {chaining && (
                <DetailRow label={t("campaigns.create.validation.multiLevel")}>
                    <DetailValue>
                        {t("campaigns.create.validation.multiLevelOn", {
                            count: chaining.maxDepth ?? DEFAULT_PREVIEW_DEPTH,
                            percent: chaining.deperditionPerLevel,
                        })}
                    </DetailValue>
                </DetailRow>
            )}
        </>
    );
}

/**
 * Which products the campaign covers. A scope the wizard can't represent
 * (nested groups, or an operator it doesn't offer) reads as a generic "custom
 * selection" rather than being misreported as something simpler.
 */
function ProductScopeRow({ draft }: { draft: CampaignDraft }) {
    const { t } = useTranslation();
    const condition = editableScopeCondition(draft);
    const label = t("campaigns.create.validation.products");

    if (isAdvancedScope(draft)) {
        return (
            <DetailRow label={label}>
                <DetailValue>
                    {t("campaigns.create.validation.productsAdvanced")}
                </DetailValue>
            </DetailRow>
        );
    }

    if (!condition) {
        return (
            <DetailRow label={label}>
                <DetailValue>
                    {t("campaigns.create.validation.productsAll")}
                </DetailValue>
            </DetailRow>
        );
    }

    const values = Array.isArray(condition.value)
        ? condition.value.join(", ")
        : String(condition.value ?? "");
    const detail =
        condition.operator === "between"
            ? `${values} – ${condition.valueTo ?? ""}`
            : values;

    return (
        <DetailRow label={label} tall>
            <Stack space="xxs" align="right">
                <DetailValue>
                    {t(
                        `campaigns.create.products.field.${condition.field}` as "campaigns.create.products.field.sku",
                        { defaultValue: condition.field }
                    )}
                    {" · "}
                    {t(
                        `campaigns.create.products.operator.${condition.operator}` as "campaigns.create.products.operator.in",
                        { defaultValue: condition.operator }
                    )}
                </DetailValue>
                <Text variant="caption" weight="medium" color="tertiary">
                    {detail}
                </Text>
            </Stack>
        </DetailRow>
    );
}

/** Target CPA + Rewards rows. Tiered lists each basket tier and its split. */
function RewardRows({
    reward,
    currencyGlyph,
    isPurchase,
}: {
    reward: ReturnType<typeof draftToRewardForm>;
    currencyGlyph: string;
    isPurchase: boolean;
}) {
    const { t } = useTranslation();
    const costLabel = t(
        isPurchase
            ? "campaigns.create.validation.targetCpa"
            : "campaigns.create.validation.targetCpaReward"
    );

    if (reward.subscription) {
        return (
            <SubscriptionRewardRows
                reward={reward}
                currencyGlyph={currencyGlyph}
            />
        );
    }

    if (reward.model === "tiered") {
        const tiers = reward.globalCpaTiers;
        return (
            <>
                <DetailRow label={costLabel}>
                    <DetailValue>
                        {t("campaigns.create.validation.tieredTiers", {
                            count: tiers.length,
                        })}
                    </DetailValue>
                </DetailRow>
                <DetailRow
                    label={t("campaigns.create.validation.rewards")}
                    tall
                >
                    <Stack space="xs" align="right">
                        {tiers.map((tier, i) => {
                            const unit =
                                tier.unit === "percent" ? "%" : currencyGlyph;
                            const from = tier.from === "" ? 0 : tier.from;
                            const range = {
                                from,
                                to: tier.to,
                                currency: currencyGlyph,
                                cost: `${tier.cpa}${unit}`,
                            };
                            return (
                                <Stack
                                    key={`${tier.from}-${tier.to}`}
                                    space="xxs"
                                    align="right"
                                >
                                    <DetailValue>
                                        {tier.to === ""
                                            ? t(
                                                  "campaigns.create.validation.tierRangeOpen",
                                                  range
                                              )
                                            : t(
                                                  "campaigns.create.validation.tierRange",
                                                  range
                                              )}
                                    </DetailValue>
                                    <Text
                                        variant="caption"
                                        weight="medium"
                                        color="tertiary"
                                    >
                                        {t(
                                            "campaigns.create.validation.ambassador",
                                            {
                                                value: `${reward.ambassadorTiers[i]?.reward ?? 0}${unit}`,
                                            }
                                        )}
                                        {" · "}
                                        {t(
                                            "campaigns.create.validation.referee",
                                            {
                                                value: `${reward.refereeTiers[i]?.reward ?? 0}${unit}`,
                                            }
                                        )}
                                    </Text>
                                </Stack>
                            );
                        })}
                    </Stack>
                </DetailRow>
            </>
        );
    }

    if (reward.model === "fixed" || reward.model === "percentage") {
        const isPercent = reward.model === "percentage";
        const unit = isPercent ? "%" : currencyGlyph;
        const cpa = isPercent ? reward.targetCpaPercent : reward.targetCpa;
        const ambassador = isPercent
            ? reward.ambassadorPercent
            : reward.ambassadorAmount;
        const referee = isPercent
            ? reward.refereePercent
            : reward.refereeAmount;
        const { frakCommission } = splitTargetCpa(cpa);

        return (
            <>
                <DetailRow label={costLabel}>
                    <DetailValue>{`${cpa}${unit}`}</DetailValue>
                </DetailRow>
                <DetailRow
                    label={t("campaigns.create.validation.rewards")}
                    tall
                >
                    <Stack space="xxs" align="right">
                        <DetailValue>
                            {t("campaigns.create.validation.ambassador", {
                                value: `${ambassador}${unit}`,
                            })}
                        </DetailValue>
                        <DetailValue>
                            {t("campaigns.create.validation.referee", {
                                value: `${referee}${unit}`,
                            })}
                        </DetailValue>
                        <Text
                            variant="caption"
                            weight="medium"
                            color="tertiary"
                        >
                            {t("campaigns.create.validation.frak", {
                                value: `${frakCommission}${unit}`,
                            })}
                        </Text>
                    </Stack>
                </DetailRow>
            </>
        );
    }

    return (
        <>
            <DetailRow label={costLabel}>
                <DetailValue muted>{EMPTY}</DetailValue>
            </DetailRow>
            <DetailRow label={t("campaigns.create.validation.rewards")}>
                <DetailValue muted>{EMPTY}</DetailValue>
            </DetailRow>
        </>
    );
}

/** Format an ISO date string for display, or `undefined` when unset. */
function formatIso(iso?: string) {
    return iso ? formatDate(new Date(iso)) : undefined;
}

/** Inverse of `getCapPeriod`: budget duration in seconds → period i18n key. */
function budgetPeriodKey(duration: number | null | undefined) {
    if (duration === getCapPeriod("daily")) return "daily";
    if (duration === getCapPeriod("weekly")) return "weekly";
    if (duration === getCapPeriod("monthly")) return "monthly";
    return "global";
}
