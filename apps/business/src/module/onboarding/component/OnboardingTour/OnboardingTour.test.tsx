import { act, fireEvent, render, screen } from "@testing-library/react";
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    type Mock,
    vi,
} from "vitest";
import type {
    StartTourOptions,
    TourHandle,
} from "@/module/onboarding/driverTour";

const { pathnameMock, demoModeMock, bareShellMock, walletMock, startMock } =
    vi.hoisted(() => ({
        pathnameMock: vi.fn(() => "/m/store-1/dashboard"),
        demoModeMock: vi.fn(() => false),
        bareShellMock: vi.fn(() => false),
        walletMock: vi.fn(() => true),
        startMock: vi.fn(),
    }));

vi.mock("@tanstack/react-router", () => ({
    useLocation: () => ({ pathname: pathnameMock() }),
}));
vi.mock("@/module/common/atoms/demoMode", () => ({
    useIsDemoMode: demoModeMock,
}));
vi.mock("@/module/common/hook/useIsBareShell", () => ({
    useIsBareShell: bareShellMock,
}));
vi.mock("@/module/common/hook/useCapabilities", () => ({
    useCapabilities: () => ({ canOnchain: walletMock() }),
}));
vi.mock("@/module/onboarding/driverTour", () => ({
    startDriverTour: startMock,
}));

import { onboardingTourStore } from "@/stores/onboardingTourStore";
import { welcomePopupStore } from "@/stores/welcomePopupStore";
import { OnboardingTour } from "./index";

const resetStores = (
    welcomeStatus: "pending" | "completed" | "dismissed" = "pending",
    autoPageTours = false
) => {
    onboardingTourStore.setState({
        welcomeStatus,
        autoPageTours,
        seenTours: [],
        autoToursOnHold: false,
        activeTour: null,
        activePart: null,
        stepIndex: 0,
        variants: {},
    });
    welcomePopupStore.setState({ hasSeenWelcome: true });
};

const flush = () =>
    act(async () => {
        await Promise.resolve();
    });

describe("OnboardingTour", () => {
    let stopTour: Mock<() => void>;
    let setSteps: Mock<(steps: StartTourOptions["steps"]) => void>;

    const lastOptions = (): StartTourOptions => {
        const call = startMock.mock.calls.at(-1);
        if (!call) throw new Error("the tour was not started");
        return call[0];
    };

    beforeEach(() => {
        vi.useFakeTimers();
        stopTour = vi.fn<() => void>();
        setSteps = vi.fn();
        startMock.mockReset();
        startMock.mockImplementation(async () => ({
            stop: stopTour,
            setSteps,
        }));
        pathnameMock.mockReturnValue("/m/store-1/dashboard");
        demoModeMock.mockReturnValue(false);
        bareShellMock.mockReturnValue(false);
        walletMock.mockReturnValue(true);
        resetStores();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe("running a tour", () => {
        beforeEach(() => {
            resetStores("dismissed");
        });

        const open = async (tourId: "welcome" | "stores" = "welcome") => {
            const view = render(<OnboardingTour />);
            act(() => onboardingTourStore.getState().startTour(tourId));
            await flush();
            return view;
        };

        it("starts nothing when no tour is active", async () => {
            render(<OnboardingTour />);
            await flush();

            expect(startMock).not.toHaveBeenCalled();
        });

        it("starts the welcome tour as skippable, without the full-tour link", async () => {
            await open("welcome");

            expect(startMock).toHaveBeenCalledTimes(1);
            expect(lastOptions()).toMatchObject({
                canSkip: true,
                canOpenFullTour: false,
                startIndex: 0,
            });
            expect(lastOptions().steps).toHaveLength(8);
        });

        it("explains payouts, not wallet linking, once a wallet is linked", async () => {
            await open("welcome");

            const ids = lastOptions().steps.map((step) => step.id);
            expect(ids).toContain("payouts");
            expect(ids).not.toContain("linkWallet");
        });

        it("swaps the payouts step for the wallet step when no wallet is linked", async () => {
            walletMock.mockReturnValue(false);
            await open("welcome");

            const ids = lastOptions().steps.map((step) => step.id);
            expect(ids).toHaveLength(8);
            expect(ids).toContain("linkWallet");
            expect(ids).not.toContain("payouts");
        });

        it("starts a page tour with the full-tour link and no skip", async () => {
            await open("stores");

            expect(lastOptions()).toMatchObject({
                canSkip: false,
                canOpenFullTour: true,
            });
        });

        it("starts a wizard tour without the full-tour link", async () => {
            pathnameMock.mockReturnValue(
                "/m/store-1/campaigns/draft/abc/budget"
            );
            const view = render(<OnboardingTour />);
            act(() =>
                onboardingTourStore.getState().startTour("campaignWizardBudget")
            );
            await flush();

            expect(lastOptions()).toMatchObject({
                canSkip: false,
                canOpenFullTour: false,
            });
            expect(lastOptions().steps.map((step) => step.id)).toEqual([
                "period",
                "amount",
                "breakdown",
                "schedule",
            ]);
            view.unmount();
        });

        describe("with choices made on the page", () => {
            const openReward = async (part?: string) => {
                pathnameMock.mockReturnValue(
                    "/m/store-1/campaigns/draft/abc/reward"
                );
                const view = render(<OnboardingTour />);
                act(() =>
                    onboardingTourStore
                        .getState()
                        .startTour("campaignWizardReward", part)
                );
                await flush();
                return view;
            };
            const stepIds = () => lastOptions().steps.map((step) => step.id);

            it("explains the chosen reward type", async () => {
                onboardingTourStore.setState({
                    variants: { rewardModel: "tiered" },
                });
                await openReward();

                expect(stepIds()).toEqual(
                    expect.arrayContaining(["model", "tiers", "addTier"])
                );
                expect(stepIds()).not.toContain("split");
            });

            it("shows only the steps of one part", async () => {
                onboardingTourStore.setState({
                    variants: { rewardModel: "percentage" },
                });
                await openReward("percentage");

                expect(
                    lastOptions().steps.every(
                        (step) => step.part === "percentage"
                    )
                ).toBe(true);
                expect(stepIds()).toContain("cost");
            });

            it("counts the tour and the parts it showed as seen", async () => {
                onboardingTourStore.setState({
                    variants: { rewardModel: "fixed" },
                });
                await openReward();

                expect(onboardingTourStore.getState().seenTours).toEqual([
                    "campaignWizardReward",
                    "campaignWizardReward:fixed",
                ]);
            });

            it("updates the open tour when a choice adds steps", async () => {
                await openReward();

                act(() =>
                    onboardingTourStore
                        .getState()
                        .setVariant("rewardModel", "percentage")
                );

                expect(startMock).toHaveBeenCalledTimes(1);
                expect(stopTour).not.toHaveBeenCalled();
                const updated = setSteps.mock.calls.at(-1)?.[0] ?? [];
                expect(updated.map((step) => step.id)).toContain("cost");
                expect(onboardingTourStore.getState().seenTours).toContain(
                    "campaignWizardReward:percentage"
                );
            });

            it("starts with the steps chosen while the tour was loading", async () => {
                let finishLoading: (tour: TourHandle) => void = () => undefined;
                startMock.mockImplementation(
                    () =>
                        new Promise((resolve) => {
                            finishLoading = resolve;
                        })
                );
                await openReward();

                act(() =>
                    onboardingTourStore
                        .getState()
                        .setVariant("rewardModel", "tiered")
                );
                await act(async () =>
                    finishLoading({ stop: stopTour, setSteps })
                );

                const updated = setSteps.mock.calls.at(-1)?.[0] ?? [];
                expect(updated.map((step) => step.id)).toContain("tiers");
            });

            it("closes a part whose choice was undone", async () => {
                onboardingTourStore.setState({
                    variants: { rewardModel: "tiered" },
                });
                await openReward("tiered");

                act(() =>
                    onboardingTourStore
                        .getState()
                        .setVariant("rewardModel", undefined)
                );

                expect(onboardingTourStore.getState().activeTour).toBeNull();
            });
        });

        it("gives the tour translated labels", async () => {
            await open("welcome");

            const { labels } = lastOptions();
            expect(labels.next).toBe("onboarding.actions.next");
            expect(labels.skip).toBe("onboarding.actions.skip");
            expect(labels.progress(2, 8)).toBe("onboarding.progress");
        });

        it("mirrors the current step in the store", async () => {
            await open("welcome");

            act(() => lastOptions().onStep(3));

            expect(onboardingTourStore.getState().stepIndex).toBe(3);
        });

        it("remembers completion", async () => {
            await open("welcome");

            act(() => lastOptions().onEnd("completed"));

            expect(onboardingTourStore.getState().activeTour).toBeNull();
            expect(onboardingTourStore.getState().welcomeStatus).toBe(
                "completed"
            );
        });

        it("remembers a dismissal", async () => {
            await open("welcome");

            act(() => lastOptions().onEnd("dismissed"));

            expect(onboardingTourStore.getState().welcomeStatus).toBe(
                "dismissed"
            );
        });

        it("keeps the welcome status when a page tour ends", async () => {
            onboardingTourStore.setState({ welcomeStatus: "pending" });
            await open("stores");

            act(() => lastOptions().onEnd("completed"));

            expect(onboardingTourStore.getState().welcomeStatus).toBe(
                "pending"
            );
        });

        it("opens the full tour from a page tour", async () => {
            await open("stores");

            act(() => lastOptions().onOpenFullTour());
            await flush();

            expect(onboardingTourStore.getState().activeTour).toBe("welcome");
            expect(startMock).toHaveBeenCalledTimes(2);
            expect(stopTour).toHaveBeenCalledTimes(1);
        });

        it("stops the tour when the component goes away", async () => {
            const view = await open("welcome");

            view.unmount();

            expect(stopTour).toHaveBeenCalledTimes(1);
        });

        it("stops a tour that finished loading after it was closed", async () => {
            let finishLoading: (tour: TourHandle) => void = () => undefined;
            startMock.mockImplementation(
                () =>
                    new Promise((resolve) => {
                        finishLoading = resolve;
                    })
            );
            await open("welcome");

            act(() => onboardingTourStore.getState().closeTour("dismissed"));
            await act(async () => finishLoading({ stop: stopTour, setSteps }));

            expect(stopTour).toHaveBeenCalledTimes(1);
        });

        it("cancels a tour that is still loading when it is closed", async () => {
            startMock.mockImplementation(() => new Promise(() => undefined));
            await open("welcome");

            act(() => onboardingTourStore.getState().closeTour("dismissed"));

            expect(lastOptions().signal?.aborted).toBe(true);
        });

        it("closes quietly when the tour cannot load", async () => {
            onboardingTourStore.setState({ welcomeStatus: "pending" });
            startMock.mockRejectedValue(new Error("chunk failed"));
            await open("welcome");

            expect(onboardingTourStore.getState().activeTour).toBeNull();
            expect(onboardingTourStore.getState().welcomeStatus).toBe(
                "pending"
            );
        });

        it("closes when the user goes to another page", async () => {
            const view = await open("welcome");

            pathnameMock.mockReturnValue("/m/store-1/members");
            view.rerender(<OnboardingTour />);

            expect(onboardingTourStore.getState().activeTour).toBeNull();
            expect(stopTour).toHaveBeenCalled();
        });

        it("gives the focus back to where it was when the tour closes", async () => {
            const opener = document.createElement("button");
            document.body.append(opener);
            opener.focus();
            await open("welcome");
            document.body.focus();

            act(() => lastOptions().onEnd("dismissed"));

            expect(opener).toHaveFocus();
            opener.remove();
        });
    });

    describe("automatic start", () => {
        const startsAfterDelay = async () => {
            render(<OnboardingTour />);
            act(() => {
                vi.advanceTimersByTime(600);
            });
            await flush();
            return onboardingTourStore.getState().activeTour === "welcome";
        };

        it("starts for a new user who closed the announcement", async () => {
            expect(await startsAfterDelay()).toBe(true);
        });

        it("does not start again once it was finished or skipped", async () => {
            resetStores("dismissed");
            expect(await startsAfterDelay()).toBe(false);
        });

        it("waits for the announcement popup to be closed", async () => {
            welcomePopupStore.setState({ hasSeenWelcome: false });
            expect(await startsAfterDelay()).toBe(false);
        });

        it("does not start in demo mode", async () => {
            demoModeMock.mockReturnValue(true);
            expect(await startsAfterDelay()).toBe(false);
        });

        it("does not start on a wizard page", async () => {
            bareShellMock.mockReturnValue(true);
            pathnameMock.mockReturnValue("/m/store-1/campaigns/draft/new");
            expect(await startsAfterDelay()).toBe(false);
        });

        it("does not start over the budget sheet", async () => {
            pathnameMock.mockReturnValue("/m/store-1/merchant/funding");
            expect(await startsAfterDelay()).toBe(false);
        });

        it("does not retry a tour that could not load on the same page", async () => {
            startMock.mockRejectedValue(new Error("chunk failed"));
            await startsAfterDelay();
            act(() => {
                vi.advanceTimersByTime(5000);
            });
            await flush();

            expect(startMock).toHaveBeenCalledTimes(1);
            expect(onboardingTourStore.getState().activeTour).toBeNull();
        });
    });

    describe("page tours on a new browser", () => {
        beforeEach(() => {
            resetStores("completed", true);
        });

        const activeAfterDelay = async () => {
            act(() => {
                vi.advanceTimersByTime(600);
            });
            await flush();
            const { activeTour, activePart } = onboardingTourStore.getState();
            return { activeTour, activePart };
        };

        it("opens the page tour on a first visit", async () => {
            pathnameMock.mockReturnValue("/m/store-1/members");
            render(<OnboardingTour />);

            expect((await activeAfterDelay()).activeTour).toBe("members");
        });

        it("opens a campaign wizard step's tour", async () => {
            bareShellMock.mockReturnValue(true);
            pathnameMock.mockReturnValue("/m/store-1/campaigns/draft/new");
            render(<OnboardingTour />);

            expect((await activeAfterDelay()).activeTour).toBe(
                "campaignWizardBasics"
            );
        });

        it("does not open a page tour that was already shown", async () => {
            onboardingTourStore.setState({ seenTours: ["members"] });
            pathnameMock.mockReturnValue("/m/store-1/members");
            render(<OnboardingTour />);

            expect((await activeAfterDelay()).activeTour).toBeNull();
        });

        it("keeps page tours on request on an existing user's browser", async () => {
            onboardingTourStore.setState({ autoPageTours: false });
            pathnameMock.mockReturnValue("/m/store-1/members");
            render(<OnboardingTour />);

            expect((await activeAfterDelay()).activeTour).toBeNull();
        });

        it("does not open page tours in demo mode", async () => {
            demoModeMock.mockReturnValue(true);
            pathnameMock.mockReturnValue("/m/store-1/members");
            render(<OnboardingTour />);

            expect((await activeAfterDelay()).activeTour).toBeNull();
        });

        it("opens only the new part when a choice is made the first time", async () => {
            onboardingTourStore.setState({
                seenTours: ["campaignWizardReward"],
                variants: { rewardModel: "tiered" },
            });
            pathnameMock.mockReturnValue(
                "/m/store-1/campaigns/draft/abc/reward"
            );
            render(<OnboardingTour />);

            expect(await activeAfterDelay()).toEqual({
                activeTour: "campaignWizardReward",
                activePart: "tiered",
            });
        });

        it("opens the welcome tour first, then the page tour once it is finished", async () => {
            onboardingTourStore.setState({ welcomeStatus: "pending" });
            render(<OnboardingTour />);
            expect((await activeAfterDelay()).activeTour).toBe("welcome");

            act(() => lastOptions().onEnd("completed"));

            expect((await activeAfterDelay()).activeTour).toBe("stores");
        });

        it("waits for the next page when the welcome tour is skipped", async () => {
            onboardingTourStore.setState({ welcomeStatus: "pending" });
            const view = render(<OnboardingTour />);
            expect((await activeAfterDelay()).activeTour).toBe("welcome");

            act(() => lastOptions().onEnd("dismissed"));
            expect((await activeAfterDelay()).activeTour).toBeNull();

            pathnameMock.mockReturnValue("/m/store-1/members");
            view.rerender(<OnboardingTour />);
            expect((await activeAfterDelay()).activeTour).toBe("members");
        });

        it("tries a tour that could not load again on the next page", async () => {
            startMock.mockRejectedValueOnce(new Error("chunk failed"));
            pathnameMock.mockReturnValue("/m/store-1/members");
            const view = render(<OnboardingTour />);
            expect((await activeAfterDelay()).activeTour).toBeNull();
            expect((await activeAfterDelay()).activeTour).toBeNull();
            expect(startMock).toHaveBeenCalledTimes(1);

            pathnameMock.mockReturnValue("/m/store-1/campaigns/list");
            view.rerender(<OnboardingTour />);

            expect((await activeAfterDelay()).activeTour).toBe("campaignsList");
            expect(startMock).toHaveBeenCalledTimes(2);
        });
    });

    describe("with the real library", () => {
        it("shows the card and moves through the steps", async () => {
            vi.useRealTimers();
            const real = await vi.importActual<
                typeof import("@/module/onboarding/driverTour")
            >("@/module/onboarding/driverTour");
            startMock.mockImplementation(real.startDriverTour);
            resetStores("dismissed");
            const target = document.createElement("a");
            target.setAttribute("data-tour", "nav-stores");
            target.getBoundingClientRect = () =>
                ({ width: 100, height: 30, top: 0, left: 0 }) as DOMRect;
            target.scrollIntoView = vi.fn();
            document.body.append(target);

            render(<OnboardingTour />);
            act(() => onboardingTourStore.getState().startTour("welcome"));

            const dialog = await screen.findByRole("dialog");
            expect(dialog).toHaveAccessibleName(
                "onboarding.welcome.intro.title"
            );

            fireEvent.click(
                screen.getByRole("button", {
                    name: "onboarding.actions.next",
                })
            );
            expect(onboardingTourStore.getState().stepIndex).toBe(1);

            fireEvent.click(
                screen.getByRole("button", {
                    name: "onboarding.actions.skip",
                })
            );
            expect(screen.queryByRole("dialog")).toBeNull();
            expect(onboardingTourStore.getState().welcomeStatus).toBe(
                "dismissed"
            );
            expect(onboardingTourStore.getState().activeTour).toBeNull();
            target.remove();
        });
    });
});
