import { useLocation } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useIsDemoMode } from "@/module/common/atoms/demoMode";
import { useIsBareShell } from "@/module/common/hook/useIsBareShell";
import {
    startDriverTour,
    type TourHandle,
    type TourLabels,
} from "@/module/onboarding/driverTour";
import {
    canAutoStartOn,
    canAutoStartPageTour,
    canOpenFullTour,
    nextUnseenTour,
    resolveTourId,
    tourKeys,
    useTours,
} from "@/module/onboarding/tours";
import { onboardingTourStore, type TourId } from "@/stores/onboardingTourStore";
import { welcomePopupStore } from "@/stores/welcomePopupStore";

const AUTO_START_DELAY_MS = 500;

type AutoTour = { tourId: TourId; part?: string };

/** The tour to open by itself on this page: the welcome tour once, then what this page shows for the first time. */
function useAutoTour(): AutoTour | null {
    const { pathname } = useLocation();
    const isDemoMode = useIsDemoMode();
    const isBare = useIsBareShell();
    const tours = useTours();
    const welcomeStatus = onboardingTourStore((s) => s.welcomeStatus);
    const autoPageTours = onboardingTourStore((s) => s.autoPageTours);
    const autoToursOnHold = onboardingTourStore((s) => s.autoToursOnHold);
    const seenTours = onboardingTourStore((s) => s.seenTours);
    const activeTour = onboardingTourStore((s) => s.activeTour);
    const hasSeenAnnouncement = welcomePopupStore((s) => s.hasSeenWelcome);

    if (activeTour || autoToursOnHold || isDemoMode || !hasSeenAnnouncement) {
        return null;
    }
    if (welcomeStatus === "pending" && !isBare && canAutoStartOn(pathname)) {
        return { tourId: "welcome" };
    }
    if (!autoPageTours || !canAutoStartPageTour(pathname)) {
        return null;
    }
    const tourId = resolveTourId(pathname);
    if (!tourId) return null;
    const unseen = nextUnseenTour(tourId, tours[tourId], seenTours);
    return unseen ? { tourId, ...unseen } : null;
}

function useAutoStartTours() {
    const { pathname } = useLocation();
    const next = useAutoTour();
    const startTour = onboardingTourStore((s) => s.startTour);
    const releaseAutoTours = onboardingTourStore((s) => s.releaseAutoTours);
    const tourId = next?.tourId;
    const part = next?.part;

    useEffect(() => {
        releaseAutoTours();
    }, [pathname, releaseAutoTours]);

    useEffect(() => {
        if (!tourId) return;
        const timer = window.setTimeout(
            () => startTour(tourId, part),
            AUTO_START_DELAY_MS
        );
        return () => window.clearTimeout(timer);
    }, [tourId, part, startTour]);
}

export function OnboardingTour() {
    useAutoStartTours();
    const activeTour = onboardingTourStore((s) => s.activeTour);
    const activePart = onboardingTourStore((s) => s.activePart);
    if (!activeTour) return null;
    return (
        <TourRunner
            key={`${activeTour}:${activePart ?? ""}`}
            tourId={activeTour}
            part={activePart}
        />
    );
}

function useTourLabels(): TourLabels {
    const { t } = useTranslation();
    return useMemo(
        () => ({
            next: t("onboarding.actions.next"),
            back: t("onboarding.actions.back"),
            done: t("onboarding.actions.done"),
            close: t("onboarding.actions.close"),
            skip: t("onboarding.actions.skip"),
            fullTour: t("onboarding.actions.fullTour"),
            progress: (current, total) =>
                t("onboarding.progress", { current, total }),
        }),
        [t]
    );
}

/**
 * Runs one tour with driver.js and mirrors its step and outcome in the store.
 * A choice made on the page while the tour is open updates its steps in place.
 */
function TourRunner({ tourId, part }: { tourId: TourId; part: string | null }) {
    const tourSteps = useTours()[tourId];
    const steps = useMemo(
        () =>
            part ? tourSteps.filter((step) => step.part === part) : tourSteps,
        [tourSteps, part]
    );
    const labels = useTourLabels();
    const setStep = onboardingTourStore((s) => s.setStep);
    const closeTour = onboardingTourStore((s) => s.closeTour);
    const abortTour = onboardingTourStore((s) => s.abortTour);
    const failTour = onboardingTourStore((s) => s.failTour);
    const startTour = onboardingTourStore((s) => s.startTour);
    const markSeen = onboardingTourStore((s) => s.markSeen);
    const { pathname } = useLocation();
    const openedOnPath = useRef(pathname);
    const stepsRef = useRef(steps);
    const tourRef = useRef<TourHandle | null>(null);

    useEffect(() => {
        const previouslyFocused = document.activeElement;
        return () => {
            if (
                previouslyFocused instanceof HTMLElement &&
                document.contains(previouslyFocused)
            ) {
                previouslyFocused.focus({ preventScroll: true });
            }
        };
    }, []);

    useEffect(() => {
        if (pathname !== openedOnPath.current) closeTour("dismissed");
    }, [pathname, closeTour]);

    useEffect(() => {
        stepsRef.current = steps;
        // The choice this part explains was undone.
        if (steps.length === 0) {
            abortTour();
            return;
        }
        if (!tourRef.current) return;
        tourRef.current.setSteps(steps);
        markSeen(tourKeys(tourId, steps));
    }, [tourId, steps, abortTour, markSeen]);

    useEffect(() => {
        const initialSteps = stepsRef.current;
        if (initialSteps.length === 0) return;
        const controller = new AbortController();
        startDriverTour({
            steps: initialSteps,
            labels,
            startIndex: Math.min(
                onboardingTourStore.getState().stepIndex,
                initialSteps.length - 1
            ),
            canSkip: tourId === "welcome",
            canOpenFullTour: canOpenFullTour(tourId),
            onStep: setStep,
            onEnd: closeTour,
            onOpenFullTour: () => startTour("welcome"),
            signal: controller.signal,
        })
            .then((tour) => {
                if (controller.signal.aborted) {
                    tour.stop();
                    return;
                }
                tourRef.current = tour;
                // The steps may have changed while driver.js was loading.
                if (stepsRef.current !== initialSteps) {
                    tour.setSteps(stepsRef.current);
                }
                markSeen(tourKeys(tourId, stepsRef.current));
            })
            .catch(() => {
                if (!controller.signal.aborted) failTour();
            });
        return () => {
            controller.abort();
            tourRef.current?.stop();
            tourRef.current = null;
        };
    }, [tourId, labels, setStep, closeTour, failTour, startTour, markSeen]);

    return null;
}
