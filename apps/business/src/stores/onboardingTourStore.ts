import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ProductScopeMode } from "@/module/campaigns/component/Creation/ProductsCampaign/utils";
import type { RewardModel } from "@/module/campaigns/component/Creation/RewardCampaign/utils";
import type { CampaignGoal } from "@/types/Campaign";
import { welcomePopupStore } from "./welcomePopupStore";

export type TourId =
    | "welcome"
    | "stores"
    | "campaignsOverview"
    | "campaignsList"
    | "campaignWizardBasics"
    | "campaignWizardGoals"
    | "campaignWizardTerritory"
    | "campaignWizardBudget"
    | "campaignWizardProducts"
    | "campaignWizardReward"
    | "campaignWizardReferralChain"
    | "campaignWizardReview"
    | "storeWizard"
    | "members"
    | "push"
    | "pushCreate"
    | "storeEdit"
    | "setupStatus"
    | "settings"
    | "billing";

/** A whole tour (`"campaignWizardReward"`) or one optional part of it (`"campaignWizardReward:tiered"`). */
export type TourKey = TourId | `${TourId}:${string}`;

/** Choices made on the current page that add steps to its tour. */
export type TourVariants = {
    /** Only the goals the wizard offers. */
    goal?: Extract<
        CampaignGoal,
        "sales" | "traffic" | "registration" | "subscription"
    >;
    productsMode?: ProductScopeMode;
    rewardModel?: RewardModel;
    referralChain?: "enabled";
    /** A saved plan the reward page cannot edit: it shows one banner instead of the fields. */
    subscriptionPlan?: "unsupported";
};

export type WelcomeTourStatus = "pending" | "completed" | "dismissed";

type OnboardingTourState = {
    welcomeStatus: WelcomeTourStatus;
    /** Page tours open by themselves the first time, on a browser that started with the welcome tour. */
    autoPageTours: boolean;
    seenTours: TourKey[];
    /** No tour opens by itself until the user leaves the page where they skipped the welcome tour, or where a tour failed to load. */
    autoToursOnHold: boolean;
    activeTour: TourId | null;
    /** When set, only the steps of this part of the active tour are shown. */
    activePart: string | null;
    stepIndex: number;
    variants: TourVariants;
    startTour: (tourId: TourId, part?: string) => void;
    setStep: (stepIndex: number) => void;
    closeTour: (outcome: "completed" | "dismissed") => void;
    /** Closes the tour without recording an outcome. */
    abortTour: () => void;
    /** Closes a tour that could not load, and holds automatic tours so they do not retry on this page. */
    failTour: () => void;
    markSeen: (keys: TourKey[]) => void;
    releaseAutoTours: () => void;
    setVariant: <K extends keyof TourVariants>(
        name: K,
        value: TourVariants[K] | undefined
    ) => void;
};

const isNewBrowser = !welcomePopupStore.getState().hasSeenWelcome;

/**
 * Guided tour state, persisted in browser storage: the welcome tour outcome,
 * whether page tours open by themselves, and the tours already shown. A
 * browser that already dismissed the "new dashboard" popup belongs to an
 * existing user: its welcome tour starts as dismissed and page tours only
 * open on request.
 */
export const onboardingTourStore = create<OnboardingTourState>()(
    persist(
        (set, get) => ({
            welcomeStatus: isNewBrowser ? "pending" : "dismissed",
            autoPageTours: isNewBrowser,
            seenTours: [],
            autoToursOnHold: false,
            activeTour: null,
            activePart: null,
            stepIndex: 0,
            variants: {},
            startTour: (tourId, part) =>
                set({
                    activeTour: tourId,
                    activePart: part ?? null,
                    stepIndex: 0,
                }),
            setStep: (stepIndex) => set({ stepIndex }),
            abortTour: () =>
                set({ activeTour: null, activePart: null, stepIndex: 0 }),
            failTour: () =>
                set({
                    activeTour: null,
                    activePart: null,
                    stepIndex: 0,
                    autoToursOnHold: true,
                }),
            closeTour: (outcome) => {
                const { activeTour, welcomeStatus, autoToursOnHold } = get();
                const isWelcome = activeTour === "welcome";
                set({
                    activeTour: null,
                    activePart: null,
                    stepIndex: 0,
                    welcomeStatus: isWelcome ? outcome : welcomeStatus,
                    autoToursOnHold:
                        autoToursOnHold ||
                        (isWelcome &&
                            welcomeStatus === "pending" &&
                            outcome === "dismissed"),
                });
            },
            markSeen: (keys) => {
                const { seenTours } = get();
                const unseen = keys.filter((key) => !seenTours.includes(key));
                if (unseen.length > 0)
                    set({ seenTours: [...seenTours, ...unseen] });
            },
            releaseAutoTours: () => {
                if (get().autoToursOnHold) set({ autoToursOnHold: false });
            },
            setVariant: (name, value) => {
                const { variants } = get();
                if (variants[name] === value) return;
                set({ variants: { ...variants, [name]: value } });
            },
        }),
        {
            name: "business_onboardingTour_v1",
            partialize: (state) => ({
                welcomeStatus: state.welcomeStatus,
                autoPageTours: state.autoPageTours,
                seenTours: state.seenTours,
            }),
        }
    )
);

// Store the first-visit flags now: they are read from the popup, which the user is about to close.
onboardingTourStore.setState({});
