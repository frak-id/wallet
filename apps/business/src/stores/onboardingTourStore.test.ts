import { beforeEach, describe, expect, it, vi } from "vitest";
import { onboardingTourStore } from "./onboardingTourStore";

const STORAGE_KEY = "business_onboardingTour_v1";

describe("onboardingTourStore", () => {
    beforeEach(() => {
        localStorage.clear();
        onboardingTourStore.setState({
            welcomeStatus: "pending",
            autoPageTours: true,
            seenTours: [],
            autoToursOnHold: false,
            activeTour: null,
            activePart: null,
            stepIndex: 0,
            variants: {},
        });
    });

    it("starts a tour on its first step", () => {
        onboardingTourStore.getState().setStep(3);
        onboardingTourStore.getState().startTour("stores");

        expect(onboardingTourStore.getState().activeTour).toBe("stores");
        expect(onboardingTourStore.getState().activePart).toBeNull();
        expect(onboardingTourStore.getState().stepIndex).toBe(0);
    });

    it("starts one part of a tour", () => {
        onboardingTourStore
            .getState()
            .startTour("campaignWizardReward", "percentage");

        expect(onboardingTourStore.getState().activePart).toBe("percentage");

        onboardingTourStore.getState().closeTour("completed");
        expect(onboardingTourStore.getState().activePart).toBeNull();
    });

    it("remembers a finished welcome tour", () => {
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().closeTour("completed");

        expect(onboardingTourStore.getState().welcomeStatus).toBe("completed");
        expect(onboardingTourStore.getState().activeTour).toBeNull();
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")).toEqual({
            state: {
                welcomeStatus: "completed",
                autoPageTours: true,
                seenTours: [],
            },
            version: 0,
        });
    });

    it("remembers the tours already shown, once each", () => {
        onboardingTourStore.getState().markSeen(["members"]);
        onboardingTourStore
            .getState()
            .markSeen(["members", "campaignWizardReward:tiered"]);

        expect(onboardingTourStore.getState().seenTours).toEqual([
            "members",
            "campaignWizardReward:tiered",
        ]);
        expect(
            JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").state
                .seenTours
        ).toEqual(["members", "campaignWizardReward:tiered"]);
    });

    it("holds automatic tours when the first welcome tour is skipped", () => {
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().closeTour("dismissed");

        expect(onboardingTourStore.getState().autoToursOnHold).toBe(true);

        onboardingTourStore.getState().releaseAutoTours();
        expect(onboardingTourStore.getState().autoToursOnHold).toBe(false);
    });

    it("does not hold automatic tours after a finished welcome tour", () => {
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().closeTour("completed");

        expect(onboardingTourStore.getState().autoToursOnHold).toBe(false);
    });

    it("does not hold automatic tours when a replayed welcome tour is skipped", () => {
        onboardingTourStore.setState({ welcomeStatus: "completed" });
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().closeTour("dismissed");

        expect(onboardingTourStore.getState().autoToursOnHold).toBe(false);
    });

    it("keeps the choices made on the page out of storage", () => {
        onboardingTourStore.getState().setVariant("rewardModel", "tiered");

        expect(onboardingTourStore.getState().variants).toEqual({
            rewardModel: "tiered",
        });
        expect(localStorage.getItem(STORAGE_KEY)).not.toContain("tiered");

        onboardingTourStore.getState().setVariant("rewardModel", undefined);
        expect(onboardingTourStore.getState().variants.rewardModel).toBe(
            undefined
        );
    });

    it("remembers a skipped welcome tour", () => {
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().closeTour("dismissed");

        expect(onboardingTourStore.getState().welcomeStatus).toBe("dismissed");
    });

    it("does not change the welcome status when a page tour closes", () => {
        onboardingTourStore.getState().startTour("members");
        onboardingTourStore.getState().closeTour("completed");

        expect(onboardingTourStore.getState().welcomeStatus).toBe("pending");
    });

    it("records the new outcome when the welcome tour is replayed", () => {
        onboardingTourStore.setState({ welcomeStatus: "dismissed" });
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().closeTour("completed");

        expect(onboardingTourStore.getState().welcomeStatus).toBe("completed");
    });

    it("closes a welcome tour that could not load without recording an outcome", () => {
        onboardingTourStore.getState().startTour("welcome");
        onboardingTourStore.getState().setStep(2);
        onboardingTourStore.getState().failTour();

        expect(onboardingTourStore.getState().activeTour).toBeNull();
        expect(onboardingTourStore.getState().stepIndex).toBe(0);
        expect(onboardingTourStore.getState().welcomeStatus).toBe("pending");
        expect(onboardingTourStore.getState().autoToursOnHold).toBe(true);
    });

    it("aborts a tour without holding automatic tours", () => {
        onboardingTourStore
            .getState()
            .startTour("campaignWizardReward", "tiered");
        onboardingTourStore.getState().abortTour();

        expect(onboardingTourStore.getState().activeTour).toBeNull();
        expect(onboardingTourStore.getState().autoToursOnHold).toBe(false);
    });

    describe("first visit", () => {
        beforeEach(() => {
            localStorage.clear();
        });

        const loadFreshStore = async () => {
            vi.resetModules();
            const mod = await import("./onboardingTourStore");
            return mod.onboardingTourStore;
        };

        it("is pending for a user who has not seen the announcement", async () => {
            const store = await loadFreshStore();

            expect(store.getState().welcomeStatus).toBe("pending");
            expect(store.getState().autoPageTours).toBe(true);
        });

        it("stores the first-visit flags before the announcement is closed", async () => {
            await loadFreshStore();
            localStorage.setItem(
                "business_welcomePopup_v1",
                JSON.stringify({
                    state: { hasSeenWelcome: true },
                    version: 0,
                })
            );
            const reloaded = await loadFreshStore();

            expect(reloaded.getState().welcomeStatus).toBe("pending");
            expect(reloaded.getState().autoPageTours).toBe(true);
        });

        it("is already dismissed for an existing user", async () => {
            localStorage.setItem(
                "business_welcomePopup_v1",
                JSON.stringify({
                    state: { hasSeenWelcome: true },
                    version: 0,
                })
            );
            const store = await loadFreshStore();

            expect(store.getState().welcomeStatus).toBe("dismissed");
            expect(store.getState().autoPageTours).toBe(false);
        });

        it("restores the saved status", async () => {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    state: { welcomeStatus: "completed" },
                    version: 0,
                })
            );
            const store = await loadFreshStore();

            expect(store.getState().welcomeStatus).toBe("completed");
        });

        it("keeps page tours on request for a user saved before they existed", async () => {
            localStorage.setItem(
                "business_welcomePopup_v1",
                JSON.stringify({
                    state: { hasSeenWelcome: true },
                    version: 0,
                })
            );
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    state: { welcomeStatus: "completed" },
                    version: 0,
                })
            );
            const store = await loadFreshStore();

            expect(store.getState().autoPageTours).toBe(false);
            expect(store.getState().seenTours).toEqual([]);
        });
    });
});
