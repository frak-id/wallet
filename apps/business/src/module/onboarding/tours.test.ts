import { renderHook } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { campaignStore } from "@/stores/campaignStore";
import {
    onboardingTourStore,
    type TourId,
    type TourVariants,
} from "@/stores/onboardingTourStore";
import {
    canAutoStartOn,
    canAutoStartPageTour,
    canOpenFullTour,
    nextUnseenTour,
    resolveTourId,
    type TourStep,
    tourKeys,
    useTours,
} from "./tours";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/module/common/hook/useCapabilities", () => ({
    useCapabilities: () => ({ canOnchain: true }),
}));

describe("resolveTourId", () => {
    it.each([
        ["/dashboard", "stores"],
        ["/m/store-1/dashboard", "stores"],
        ["/m/store-1/merchant/funding", "stores"],
        ["/m/store-1/campaigns", "campaignsOverview"],
        ["/m/store-1/campaigns/", "campaignsOverview"],
        ["/m/store-1/campaigns/list", "campaignsList"],
        ["/m/store-1/campaigns/draft/new", "campaignWizardBasics"],
        ["/m/store-1/campaigns/draft/abc", "campaignWizardBasics"],
        ["/m/store-1/campaigns/draft/abc/goals", "campaignWizardGoals"],
        ["/m/store-1/campaigns/draft/abc/territory", "campaignWizardTerritory"],
        ["/m/store-1/campaigns/draft/abc/products", "campaignWizardProducts"],
        [
            "/m/store-1/campaigns/draft/abc/referral-chain",
            "campaignWizardReferralChain",
        ],
        ["/m/store-1/campaigns/draft/abc/budget", "campaignWizardBudget"],
        ["/m/store-1/campaigns/draft/abc/budget/", "campaignWizardBudget"],
        ["/m/store-1/campaigns/draft/abc/reward", "campaignWizardReward"],
        ["/m/store-1/campaigns/draft/abc/validation", "campaignWizardReview"],
        ["/campaigns/draft/abc/validation", "campaignWizardReview"],
        ["/merchant/new", "storeWizard"],
        ["/m/store-1/members", "members"],
        ["/m/store-1/push", "push"],
        ["/m/store-1/push/create", "pushCreate"],
        ["/m/store-1/merchant", "storeEdit"],
        ["/m/store-1/merchant/team", "storeEdit"],
        ["/m/store-1/merchant/customize", "storeEdit"],
        ["/m/store-1/merchant/setup-status", "setupStatus"],
        ["/settings", "settings"],
        ["/settings/billing", "billing"],
    ])("maps %s to the %s tour", (pathname, tourId) => {
        expect(resolveTourId(pathname)).toBe(tourId);
    });

    it.each([
        "/m/store-1/campaigns/affiliate-report",
        "/m/store-1/campaigns/abc",
    ])("has no tour on %s", (pathname) => {
        expect(resolveTourId(pathname)).toBeNull();
    });

    it("has no tour on Frak staff pages", () => {
        expect(resolveTourId("/internal")).toBeNull();
        expect(resolveTourId("/internal/bank")).toBeNull();
    });

    it("falls back to the welcome tour on other pages", () => {
        expect(resolveTourId("/something-else")).toBe("welcome");
    });
});

describe("canOpenFullTour", () => {
    it.each<TourId>([
        "stores",
        "campaignsOverview",
        "campaignsList",
        "members",
        "push",
        "setupStatus",
        "settings",
        "billing",
    ])("is offered on the %s tour", (tourId) => {
        expect(canOpenFullTour(tourId)).toBe(true);
    });

    it.each<TourId>([
        "welcome",
        "campaignWizardBasics",
        "campaignWizardGoals",
        "campaignWizardTerritory",
        "campaignWizardBudget",
        "campaignWizardProducts",
        "campaignWizardReward",
        "campaignWizardReferralChain",
        "campaignWizardReview",
        "storeWizard",
        "storeEdit",
        "pushCreate",
    ])("is not offered on the %s tour", (tourId) => {
        expect(canOpenFullTour(tourId)).toBe(false);
    });
});

describe("canAutoStartOn", () => {
    it("only allows pages without a sheet or a wizard", () => {
        expect(canAutoStartOn("/m/store-1/dashboard")).toBe(true);
        expect(canAutoStartOn("/m/store-1/campaigns")).toBe(true);
        expect(canAutoStartOn("/m/store-1/members")).toBe(true);
        expect(canAutoStartOn("/m/store-1/merchant/funding")).toBe(false);
        expect(canAutoStartOn("/m/store-1/campaigns/draft/new")).toBe(false);
        expect(canAutoStartOn("/settings")).toBe(false);
        expect(canAutoStartOn("/internal")).toBe(false);
    });
});

describe("canAutoStartPageTour", () => {
    it.each([
        "/m/store-1/dashboard",
        "/m/store-1/campaigns/list",
        "/m/store-1/campaigns/draft/new",
        "/m/store-1/campaigns/draft/abc/reward",
        "/m/store-1/members",
        "/m/store-1/merchant/team",
        "/merchant/new",
        "/settings",
    ])("allows %s", (pathname) => {
        expect(canAutoStartPageTour(pathname)).toBe(true);
    });

    it.each([
        "/m/store-1/merchant/funding",
        "/merchant/store-1/funding",
        "/m/store-1/campaigns/abc",
        "/internal",
        "/something-else",
    ])("does not allow %s", (pathname) => {
        expect(canAutoStartPageTour(pathname)).toBe(false);
    });
});

const step = (id: string, part?: string): TourStep => ({
    id,
    title: id,
    body: id,
    part,
});

describe("tourKeys", () => {
    it("names the tour and each of its parts once", () => {
        const steps = [
            step("model"),
            step("cost", "fixed"),
            step("split", "fixed"),
            step("lockup"),
        ];

        expect(tourKeys("campaignWizardReward", steps)).toEqual([
            "campaignWizardReward",
            "campaignWizardReward:fixed",
        ]);
    });
});

describe("nextUnseenTour", () => {
    const steps = [step("model"), step("cost", "fixed"), step("lockup")];

    it("shows the whole tour the first time", () => {
        expect(nextUnseenTour("campaignWizardReward", steps, [])).toEqual({});
    });

    it("shows a part the first time its choice is made", () => {
        expect(
            nextUnseenTour("campaignWizardReward", steps, [
                "campaignWizardReward",
            ])
        ).toEqual({ part: "fixed" });
    });

    it("shows nothing once the tour and its parts were seen", () => {
        expect(
            nextUnseenTour("campaignWizardReward", steps, [
                "campaignWizardReward",
                "campaignWizardReward:fixed",
            ])
        ).toBeNull();
    });
});

describe("useTours on a subscription campaign", () => {
    function stepIds(
        subscription: boolean,
        variants: TourVariants = { rewardModel: "fixed" }
    ) {
        onTestFinished(() => {
            campaignStore.getState().reset();
            onboardingTourStore.setState({ variants: {} });
        });
        campaignStore.getState().updateDraft((draft) => ({
            ...draft,
            rule: {
                ...draft.rule,
                trigger: "purchase",
                subscription: subscription ? {} : undefined,
            },
        }));
        onboardingTourStore.setState({ variants });
        const { result } = renderHook(() => useTours());
        const rewardStep = (id: string) =>
            result.current.campaignWizardReward.find((s) => s.id === id);
        return {
            rewardStep,
            goals: result.current.campaignWizardGoals.map((s) => s.id),
            budget: result.current.campaignWizardBudget.map((s) => s.id),
            reward: result.current.campaignWizardReward.map((s) => s.id),
            costTitle: result.current.campaignWizardReward.find(
                (s) => s.id === "cost"
            )?.title,
        };
    }

    it("walks through the plan on the budget and reward steps", () => {
        const { rewardStep, goals, ...steps } = stepIds(true);
        expect(goals).toEqual(["goal"]);
        expect(rewardStep("model")?.body).toBe(
            "onboarding.campaignWizardReward.model.bodySubscription"
        );
        expect(steps).toEqual({
            budget: ["period", "amount", "breakdown", "plan", "schedule"],
            reward: [
                "progression",
                "model",
                "cost",
                "split",
                "periods",
                "eligibility",
                "expiry",
                "lockup",
                "qualify",
            ],
            costTitle: "onboarding.campaignWizardReward.cost.title",
        });
    });

    it("keeps the plan steps out of a one-time sales campaign", () => {
        const { rewardStep, goals, ...steps } = stepIds(false);
        expect(rewardStep("model")?.body).toBe(
            "onboarding.campaignWizardReward.model.body"
        );
        expect(steps).toEqual({
            budget: ["period", "amount", "breakdown", "schedule"],
            reward: [
                "model",
                "cost",
                "split",
                "eligibility",
                "lockup",
                "qualify",
            ],
            costTitle: "onboarding.campaignWizardReward.costPurchase.title",
        });
    });

    it("words a percentage plan per payment and adds the periods", () => {
        const { rewardStep, reward } = stepIds(true, {
            rewardModel: "percentage",
        });

        expect(reward).toEqual([
            "progression",
            "model",
            "cost",
            "split",
            "periods",
            "eligibility",
            "expiry",
            "lockup",
            "qualify",
        ]);
        expect(rewardStep("cost")?.title).toBe(
            "onboarding.campaignWizardReward.costPercentagePlan.title"
        );
        expect(rewardStep("split")?.body).toBe(
            "onboarding.campaignWizardReward.splitPercentagePlan.body"
        );
    });

    it("words a percentage sale per order", () => {
        const { rewardStep } = stepIds(false, { rewardModel: "percentage" });

        expect(rewardStep("cost")?.title).toBe(
            "onboarding.campaignWizardReward.costPercentage.title"
        );
        expect(rewardStep("split")?.body).toBe(
            "onboarding.campaignWizardReward.splitPercentage.body"
        );
    });

    it("has no periods, basis or eligibility step on a tiered plan", () => {
        const { reward } = stepIds(true, { rewardModel: "tiered" });

        expect(reward).toEqual([
            "progression",
            "model",
            "tiers",
            "addTier",
            "expiry",
            "lockup",
            "qualify",
        ]);
    });

    it("shrinks the reward tour to the banner on an unsupported plan", () => {
        const { reward, rewardStep } = stepIds(true, {
            rewardModel: "fixed",
            subscriptionPlan: "unsupported",
        });

        expect(reward).toEqual(["unsupported"]);
        expect(rewardStep("unsupported")?.target).toBe(
            "campaign-reward-unsupported"
        );
    });

    it("keeps the full reward tour when the unsupported flag is set on a sale", () => {
        const { reward } = stepIds(false, {
            rewardModel: "fixed",
            subscriptionPlan: "unsupported",
        });

        expect(reward).toContain("cost");
    });

    it("adds the Subscriptions goal card only once that goal is picked", () => {
        expect(stepIds(true, { goal: "subscription" }).goals).toEqual([
            "goal",
            "subscription",
        ]);
        expect(stepIds(false, { goal: "sales" }).goals).toEqual([
            "goal",
            "sales",
        ]);
    });
});
