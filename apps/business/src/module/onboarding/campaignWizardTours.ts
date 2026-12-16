import type { TFunction } from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
    DEFAULT_MAX_DEPTH,
    MAX_DEPERDITION_PER_LEVEL,
    MAX_REWARDED_LEVELS,
    MIN_DEPERDITION_PER_LEVEL,
} from "@/module/campaigns/component/Creation/ReferralChainCampaign/utils";
import { FRAK_COMMISSION_PERCENT } from "@/module/campaigns/component/Creation/RewardCampaign/cpa";
import { supportsMatchedBasis } from "@/module/campaigns/component/Creation/RewardCampaign/utils";
import { campaignStore, isPurchaseCampaign } from "@/stores/campaignStore";
import {
    onboardingTourStore,
    type TourVariants,
} from "@/stores/onboardingTourStore";
import type { TourStep } from "./tours";

export type CampaignWizardTourId =
    | "campaignWizardBasics"
    | "campaignWizardGoals"
    | "campaignWizardTerritory"
    | "campaignWizardBudget"
    | "campaignWizardProducts"
    | "campaignWizardReward"
    | "campaignWizardReferralChain"
    | "campaignWizardReview";

type RewardModel = NonNullable<TourVariants["rewardModel"]>;

type CampaignShape = {
    isPurchase: boolean;
    isScoped: boolean;
    isSubscription: boolean;
};

const percent = FRAK_COMMISSION_PERCENT;

/** Marks steps as one optional part of a tour, shown only while that choice is made. */
function inPart(part: string, steps: TourStep[]): TourStep[] {
    return steps.map((step) => ({ ...step, part }));
}

function goalTour(t: TFunction, goal: TourVariants["goal"]): TourStep[] {
    const goalSteps = {
        sales: {
            id: "sales",
            target: "campaign-goal",
            side: "bottom",
            title: t("onboarding.campaignWizardGoals.sales.title"),
            body: t("onboarding.campaignWizardGoals.sales.body"),
        },
        traffic: {
            id: "traffic",
            target: "campaign-goal",
            side: "bottom",
            title: t("onboarding.campaignWizardGoals.traffic.title"),
            body: t("onboarding.campaignWizardGoals.traffic.body"),
        },
        registration: {
            id: "registration",
            target: "campaign-goal",
            side: "bottom",
            title: t("onboarding.campaignWizardGoals.registration.title"),
            body: t("onboarding.campaignWizardGoals.registration.body"),
        },
        subscription: {
            id: "subscription",
            target: "goal-subscription",
            side: "bottom",
            title: t("onboarding.campaignWizardGoals.subscription.title"),
            body: t("onboarding.campaignWizardGoals.subscription.body"),
        },
    } satisfies Record<NonNullable<typeof goal>, TourStep>;

    return [
        {
            id: "goal",
            target: "campaign-goal",
            side: "bottom",
            title: t("onboarding.campaignWizardGoals.goal.title"),
            body: t("onboarding.campaignWizardGoals.goal.body"),
        },
        ...(goal ? inPart(goal, [goalSteps[goal]]) : []),
    ];
}

function productsTour(
    t: TFunction,
    productsMode: TourVariants["productsMode"]
): TourStep[] {
    const scope: TourStep = {
        id: "scope",
        target: "campaign-products-scope",
        side: "bottom",
        title: t("onboarding.campaignWizardProducts.scope.title"),
        body: t("onboarding.campaignWizardProducts.scope.body"),
    };
    if (productsMode !== "specific") return [scope];
    return [
        scope,
        ...inPart("specific", [
            {
                id: "predicate",
                target: "campaign-products-predicate",
                side: "bottom",
                title: t("onboarding.campaignWizardProducts.predicate.title"),
                body: t("onboarding.campaignWizardProducts.predicate.body"),
            },
            {
                id: "values",
                target: "campaign-products-values",
                side: "top",
                title: t("onboarding.campaignWizardProducts.values.title"),
                body: t("onboarding.campaignWizardProducts.values.body"),
            },
            {
                id: "exclude",
                target: "campaign-products-predicate",
                side: "bottom",
                title: t("onboarding.campaignWizardProducts.exclude.title"),
                body: t("onboarding.campaignWizardProducts.exclude.body"),
            },
        ]),
    ];
}

/** The steps a reward type adds below the reward type card. */
function rewardModelSteps(
    t: TFunction,
    model: RewardModel,
    { isPurchase, isScoped, isSubscription }: CampaignShape
): TourStep[] {
    // A plan pays on the whole payment, so it has no basis to pick.
    const basis: TourStep[] =
        isScoped && !isSubscription
            ? [
                  {
                      id: "basis",
                      target: "campaign-reward-basis",
                      side: "bottom",
                      title: t("onboarding.campaignWizardReward.basis.title"),
                      body: t("onboarding.campaignWizardReward.basis.body"),
                  },
              ]
            : [];
    const split = {
        id: "split",
        target: "campaign-reward-split",
        side: "bottom",
        title: t("onboarding.campaignWizardReward.split.title"),
    } as const;
    // A plan pays a share of each payment, not of an order.
    const percentageCost = isSubscription
        ? "costPercentagePlan"
        : "costPercentage";
    const percentageSplit = isSubscription
        ? "splitPercentagePlan"
        : "splitPercentage";

    if (model === "tiered") {
        return [
            {
                id: "tiers",
                target: "campaign-reward-tiers",
                side: "bottom",
                title: t("onboarding.campaignWizardReward.tiers.title"),
                body: t("onboarding.campaignWizardReward.tiers.body", {
                    percent,
                }),
            },
            {
                id: "addTier",
                target: "campaign-reward-add-tier",
                side: "top",
                title: t("onboarding.campaignWizardReward.addTier.title"),
                body: t("onboarding.campaignWizardReward.addTier.body"),
            },
            ...basis,
        ];
    }
    if (model === "percentage") {
        return [
            {
                id: "cost",
                target: "campaign-reward-cost",
                side: "bottom",
                title: t(
                    `onboarding.campaignWizardReward.${percentageCost}.title`
                ),
                body: t(
                    `onboarding.campaignWizardReward.${percentageCost}.body`,
                    { percent }
                ),
            },
            {
                ...split,
                body: t(
                    `onboarding.campaignWizardReward.${percentageSplit}.body`
                ),
            },
            ...basis,
        ];
    }
    // A plan prices each reward, not the paying customer.
    const cost = isPurchase && !isSubscription ? "costPurchase" : "cost";
    return [
        {
            id: "cost",
            target: "campaign-reward-cost",
            side: "bottom",
            title: t(`onboarding.campaignWizardReward.${cost}.title`),
            body: t("onboarding.campaignWizardReward.cost.body", { percent }),
        },
        { ...split, body: t("onboarding.campaignWizardReward.split.body") },
    ];
}

function planPeriodsStep(t: TFunction): TourStep {
    return {
        id: "periods",
        target: "campaign-reward-add-period",
        side: "top",
        title: t("onboarding.campaignWizardReward.periods.title"),
        body: t("onboarding.campaignWizardReward.periods.body"),
    };
}

function modelBodyKey(isPurchase: boolean, isSubscription: boolean) {
    if (!isPurchase)
        return "onboarding.campaignWizardReward.model.bodyFixedOnly";
    return isSubscription
        ? "onboarding.campaignWizardReward.model.bodySubscription"
        : "onboarding.campaignWizardReward.model.body";
}

function rewardTour(
    t: TFunction,
    model: TourVariants["rewardModel"],
    campaign: CampaignShape,
    plan: TourVariants["subscriptionPlan"]
): TourStep[] {
    const { isPurchase, isSubscription } = campaign;
    if (isSubscription && plan === "unsupported") {
        return [
            {
                id: "unsupported",
                target: "campaign-reward-unsupported",
                side: "bottom",
                title: t("onboarding.campaignWizardReward.unsupported.title"),
                body: t("onboarding.campaignWizardReward.unsupported.body"),
            },
        ];
    }
    const progression: TourStep = {
        id: "progression",
        target: "campaign-reward-progression",
        side: "bottom",
        title: t("onboarding.campaignWizardReward.progression.title"),
        body: t("onboarding.campaignWizardReward.progression.body"),
    };
    const expiry: TourStep = {
        id: "expiry",
        target: "campaign-reward-expiry",
        side: "top",
        title: t("onboarding.campaignWizardReward.expiry.title"),
        body: t("onboarding.campaignWizardReward.expiry.body"),
    };
    // Only a fixed or % model opens the plan periods.
    const modelSteps = (model: RewardModel) =>
        isSubscription && model !== "tiered"
            ? [...rewardModelSteps(t, model, campaign), planPeriodsStep(t)]
            : rewardModelSteps(t, model, campaign);
    const eligibility: TourStep = {
        id: "eligibility",
        target: "campaign-reward-eligibility",
        side: "top",
        title: t("onboarding.campaignWizardReward.eligibility.title"),
        body: t("onboarding.campaignWizardReward.eligibility.body"),
    };
    const lockup: TourStep = {
        id: "lockup",
        target: "campaign-reward-lockup",
        side: "top",
        title: t("onboarding.campaignWizardReward.lockup.title"),
        body: t("onboarding.campaignWizardReward.lockup.body"),
    };
    return [
        ...(isSubscription ? [progression] : []),
        {
            id: "model",
            target: "campaign-reward-model",
            side: "bottom",
            title: t("onboarding.campaignWizardReward.model.title"),
            body: t(modelBodyKey(isPurchase, isSubscription)),
        },
        ...(model ? inPart(model, modelSteps(model)) : []),
        // Minimum order and payout delay only exist on an order.
        ...(isPurchase && model !== "tiered" ? [eligibility] : []),
        ...(isSubscription ? [expiry] : []),
        ...(isPurchase ? [lockup] : []),
        {
            id: "qualify",
            target: "campaign-reward-qualify",
            side: "top",
            title: t("onboarding.campaignWizardReward.qualify.title"),
            body: t("onboarding.campaignWizardReward.qualify.body"),
        },
    ];
}

function referralChainTour(
    t: TFunction,
    referralChain: TourVariants["referralChain"]
): TourStep[] {
    const toggle: TourStep = {
        id: "toggle",
        target: "campaign-chain-toggle",
        side: "bottom",
        title: t("onboarding.campaignWizardReferralChain.toggle.title"),
        body: t("onboarding.campaignWizardReferralChain.toggle.body"),
    };
    if (referralChain !== "enabled") return [toggle];
    return [
        toggle,
        ...inPart("enabled", [
            {
                id: "share",
                target: "campaign-chain-share",
                side: "bottom",
                title: t("onboarding.campaignWizardReferralChain.share.title"),
                body: t("onboarding.campaignWizardReferralChain.share.body", {
                    min: MIN_DEPERDITION_PER_LEVEL,
                    max: MAX_DEPERDITION_PER_LEVEL,
                }),
            },
            {
                id: "levels",
                target: "campaign-chain-levels",
                side: "bottom",
                title: t("onboarding.campaignWizardReferralChain.levels.title"),
                body: t("onboarding.campaignWizardReferralChain.levels.body", {
                    max: MAX_REWARDED_LEVELS,
                    levels: DEFAULT_MAX_DEPTH,
                }),
            },
            {
                id: "preview",
                target: "campaign-chain-preview",
                side: "top",
                title: t(
                    "onboarding.campaignWizardReferralChain.preview.title"
                ),
                body: t("onboarding.campaignWizardReferralChain.preview.body"),
            },
        ]),
    ];
}

/** One tour per campaign wizard step, with extra parts for the choices made on that step. */
export function useCampaignWizardTours(): Record<
    CampaignWizardTourId,
    TourStep[]
> {
    const { t } = useTranslation();
    const variants = onboardingTourStore((s) => s.variants);
    const isPurchase = campaignStore((s) => isPurchaseCampaign(s.draft.rule));
    const isScoped = campaignStore((s) => supportsMatchedBasis(s.draft));
    const isSubscription = campaignStore(
        (s) => s.draft.rule.subscription !== undefined
    );

    return useMemo(
        () => ({
            campaignWizardBasics: [
                {
                    id: "steps",
                    target: "wizard-steps",
                    side: "right",
                    title: t("onboarding.campaignWizardBasics.steps.title"),
                    body: t("onboarding.campaignWizardBasics.steps.body"),
                },
                {
                    id: "title",
                    target: "campaign-title",
                    side: "bottom",
                    title: t("onboarding.campaignWizardBasics.title.title"),
                    body: t("onboarding.campaignWizardBasics.title.body"),
                },
                {
                    id: "store",
                    target: "campaign-store",
                    side: "bottom",
                    title: t("onboarding.campaignWizardBasics.store.title"),
                    body: t("onboarding.campaignWizardBasics.store.body"),
                },
                {
                    id: "currency",
                    target: "campaign-currency",
                    side: "top",
                    title: t("onboarding.campaignWizardBasics.currency.title"),
                    body: t("onboarding.campaignWizardBasics.currency.body"),
                },
                {
                    id: "saveDraft",
                    target: "campaign-save-draft",
                    side: "bottom",
                    title: t("onboarding.campaignWizardBasics.saveDraft.title"),
                    body: t("onboarding.campaignWizardBasics.saveDraft.body"),
                },
            ],
            campaignWizardGoals: goalTour(t, variants.goal),
            campaignWizardTerritory: [
                {
                    id: "countries",
                    target: "campaign-countries",
                    side: "bottom",
                    title: t(
                        "onboarding.campaignWizardTerritory.countries.title"
                    ),
                    body: t(
                        "onboarding.campaignWizardTerritory.countries.body"
                    ),
                },
                {
                    id: "special",
                    target: "campaign-special-categories",
                    side: "top",
                    title: t(
                        "onboarding.campaignWizardTerritory.special.title"
                    ),
                    body: t("onboarding.campaignWizardTerritory.special.body"),
                },
            ],
            campaignWizardBudget: [
                {
                    id: "period",
                    target: "campaign-budget-period",
                    side: "bottom",
                    title: t("onboarding.campaignWizardBudget.period.title"),
                    body: t("onboarding.campaignWizardBudget.period.body"),
                },
                {
                    id: "amount",
                    target: "campaign-budget-amount",
                    side: "bottom",
                    title: t("onboarding.campaignWizardBudget.amount.title"),
                    body: t("onboarding.campaignWizardBudget.amount.body"),
                },
                {
                    id: "breakdown",
                    target: "campaign-budget-breakdown",
                    side: "bottom",
                    title: t("onboarding.campaignWizardBudget.breakdown.title"),
                    body: t("onboarding.campaignWizardBudget.breakdown.body", {
                        percent,
                    }),
                },
                ...(isSubscription
                    ? [
                          {
                              id: "plan",
                              target: "campaign-budget-plan",
                              side: "top",
                              title: t(
                                  "onboarding.campaignWizardBudget.plan.title"
                              ),
                              body: t(
                                  "onboarding.campaignWizardBudget.plan.body"
                              ),
                          } satisfies TourStep,
                      ]
                    : []),
                {
                    id: "schedule",
                    target: "campaign-budget-schedule",
                    side: "top",
                    title: t("onboarding.campaignWizardBudget.schedule.title"),
                    body: t("onboarding.campaignWizardBudget.schedule.body"),
                },
            ],
            campaignWizardProducts: productsTour(t, variants.productsMode),
            campaignWizardReward: rewardTour(
                t,
                variants.rewardModel,
                { isPurchase, isScoped, isSubscription },
                variants.subscriptionPlan
            ),
            campaignWizardReferralChain: referralChainTour(
                t,
                variants.referralChain
            ),
            campaignWizardReview: [
                {
                    id: "summary",
                    target: "campaign-summary",
                    side: "top",
                    title: t("onboarding.campaignWizardReview.summary.title"),
                    body: t("onboarding.campaignWizardReview.summary.body"),
                },
                {
                    id: "publish",
                    target: "campaign-publish",
                    side: "top",
                    title: t("onboarding.campaignWizardReview.publish.title"),
                    body: t("onboarding.campaignWizardReview.publish.body"),
                },
            ],
        }),
        [t, variants, isPurchase, isScoped, isSubscription]
    );
}
