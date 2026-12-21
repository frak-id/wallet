import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { campaignStore } from "@/stores/campaignStore";
import {
    onboardingTourStore,
    type TourVariants,
} from "@/stores/onboardingTourStore";
import type { RuleConditions } from "@/types/Campaign";
import { useTours } from "./tours";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const { canOnchain } = vi.hoisted(() => ({ canOnchain: { value: true } }));
vi.mock("@/module/common/hook/useCapabilities", () => ({
    useCapabilities: () => ({ canOnchain: canOnchain.value }),
}));

/** Steps about the whole page or the product, with nothing on screen to point at. */
const CENTERED = new Set([
    "welcome.intro",
    "welcome.payouts",
    "welcome.linkWallet",
    "stores.overview",
    "campaignsOverview.overview",
]);

const PRODUCT_SCOPE = [
    { field: "sku", operator: "in", value: ["A"] },
] as unknown as RuleConditions;

/** Every choice a page can make, so that each optional step is rendered at least once. */
const VARIANTS: TourVariants[] = [
    {},
    { goal: "sales", productsMode: "specific", rewardModel: "fixed" },
    { goal: "traffic", productsMode: "all", rewardModel: "percentage" },
    { goal: "registration", rewardModel: "tiered", referralChain: "enabled" },
    {
        goal: "subscription",
        rewardModel: "fixed",
        subscriptionPlan: "unsupported",
    },
];

function setCampaign(
    isPurchase: boolean,
    isScoped: boolean,
    isSubscription: boolean
) {
    const { draft } = campaignStore.getState();
    campaignStore.setState({
        draft: {
            ...draft,
            rule: {
                ...draft.rule,
                trigger: isPurchase ? "purchase" : "referral",
                productScope: isScoped ? PRODUCT_SCOPE : undefined,
                subscription: isSubscription ? {} : undefined,
            },
        },
    });
}

const BOTH = [true, false];
const CASES = BOTH.flatMap((onchain) =>
    BOTH.flatMap((isPurchase) =>
        BOTH.flatMap((isScoped) =>
            BOTH.flatMap((isSubscription) =>
                VARIANTS.map((variants) => ({
                    onchain,
                    isPurchase,
                    isScoped,
                    isSubscription,
                    variants,
                }))
            )
        )
    )
);

function stepsFor({
    onchain,
    isPurchase,
    isScoped,
    isSubscription,
    variants,
}: (typeof CASES)[number]) {
    canOnchain.value = onchain;
    setCampaign(isPurchase, isScoped, isSubscription);
    onboardingTourStore.setState({ variants });
    const { result, unmount } = renderHook(() => useTours());
    unmount();
    return Object.entries(result.current).flatMap(([tourId, tourSteps]) =>
        tourSteps.map((step) => ({
            key: `${tourId}.${step.id}`,
            target: step.target,
        }))
    );
}

function allSteps() {
    return CASES.flatMap(stepsFor);
}

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return entry.name.endsWith(".tsx") && !entry.name.includes(".test.")
            ? [path]
            : [];
    });
}

describe("tour anchors", () => {
    it("covers every optional step of the campaign wizard", () => {
        const keys = allSteps().map((step) => step.key);

        expect(keys).toEqual(
            expect.arrayContaining([
                "campaignWizardGoals.sales",
                "campaignWizardGoals.traffic",
                "campaignWizardGoals.registration",
                "campaignWizardGoals.subscription",
                "campaignWizardBudget.plan",
                "campaignWizardProducts.values",
                "campaignWizardReward.split",
                "campaignWizardReward.basis",
                "campaignWizardReward.tiers",
                "campaignWizardReward.addTier",
                "campaignWizardReward.eligibility",
                "campaignWizardReward.progression",
                "campaignWizardReward.periods",
                "campaignWizardReward.expiry",
                "campaignWizardReward.unsupported",
                "campaignWizardReward.lockup",
                "campaignWizardReferralChain.preview",
            ])
        );
    });

    it("points every step at an element, except the page and product intros", () => {
        const untargeted = allSteps()
            .filter((step) => !step.target && !CENTERED.has(step.key))
            .map((step) => step.key);

        expect([...new Set(untargeted)]).toEqual([]);
    });

    it("only targets data-tour values that exist in the app", () => {
        const anchorLines = sourceFiles(join(__dirname, "../.."))
            .flatMap((file) => readFileSync(file, "utf8").split("\n"))
            .filter((line) => /data-tour|dataTour/.test(line));
        const missing = allSteps()
            .map((step) => step.target)
            .filter((target): target is string => Boolean(target))
            .filter(
                (target) =>
                    !anchorLines.some((line) => line.includes(`"${target}"`))
            );

        expect([...new Set(missing)]).toEqual([]);
    });
});
