import { REFERRAL_SUCCESS_EVENT } from "@frak-labs/core-sdk/actions";
import { fireEvent, render, waitFor } from "@testing-library/preact";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PromotionOffer } from "@/rewards/promotionOffer";
import { Banner } from "./Banner";

// Hoisted mocks for per-test control
const coreSdkMock = vi.hoisted(() => ({
    isInAppBrowser: false,
    redirectToExternalBrowser: vi.fn(),
    trackEvent: vi.fn(),
    detectPageLanguage: () => "en" as const,
    // Not stubbed: Banner sanitizes `products` before handing them to the
    // (mocked) `useReward`, so the real behavior is needed here.
    sanitizeProductDetailsList: (input: unknown) =>
        Array.isArray(input) && input.length > 0 ? input : undefined,
    sdkConfigStore: {
        getConfig: () => ({ components: undefined }),
    },
}));

vi.mock("@frak-labs/core-sdk", () => coreSdkMock);

vi.mock("@/hooks/useClientReady", () => ({
    useClientReady: vi.fn(() => ({
        shouldRender: true,
        isHidden: false,
        isClientReady: true,
    })),
}));

vi.mock("@/hooks/usePlacement", () => ({
    usePlacement: vi.fn(() => undefined),
}));

vi.mock("@/hooks/useLightDomStyles", () => ({
    useLightDomStyles: vi.fn(),
}));

vi.mock("@/hooks/useReward", () => ({
    useReward: vi.fn(() => ({ reward: undefined })),
}));

// Import after mocks for per-test override
import * as useClientReadyHook from "@/hooks/useClientReady";
import * as usePlacementHook from "@/hooks/usePlacement";
import * as useRewardHook from "@/hooks/useReward";

// Sequential: tests mutate window event listeners and vi.mock state for
// shared hooks, so they depend on the workspace's in-file sequential
// execution.
describe("Banner", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        coreSdkMock.isInAppBrowser = false;
        coreSdkMock.redirectToExternalBrowser = vi.fn();

        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: true,
        });
        vi.mocked(usePlacementHook.usePlacement).mockReturnValue(undefined);
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: undefined,
            upTo: false,
            from: false,
            plan: false,
            hasReward: false,
        });
    });

    it("should not render when shouldRender is false", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: false,
            isHidden: false,
            isClientReady: false,
        });

        const { container } = render(<Banner />);
        expect(container.querySelector(".frak-banner")).toBeNull();
    });

    it("should not render when isHidden is true", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: true,
            isClientReady: true,
        });

        const { container } = render(<Banner />);
        expect(container.querySelector(".frak-banner")).toBeNull();
    });

    it("should not render when no mode is detected", () => {
        const { container } = render(<Banner />);
        expect(container.querySelector(".frak-banner")).toBeNull();
    });

    it("should render in-app banner when isInAppBrowser is true and allowInappRedirect is enabled", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect />);
        const banner = container.querySelector(".frak-banner");
        expect(banner).toBeInTheDocument();
    });

    it("should NOT render in-app banner when allowInappRedirect is unset (default off)", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner />);
        expect(container.querySelector(".frak-banner")).toBeNull();
    });

    it("should NOT render in-app banner when allowInappRedirect is explicitly false", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect={false} />);
        expect(container.querySelector(".frak-banner")).toBeNull();
    });

    it("should accept the string 'true' for HTML attribute usage", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect="true" />);
        expect(container.querySelector(".frak-banner")).toBeInTheDocument();
    });

    it("should treat the string 'false' as disabled", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(
            <Banner allowInappRedirect={"false" as const} />
        );
        expect(container.querySelector(".frak-banner")).toBeNull();
    });

    it("should show default in-app text", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect />);
        const title = container.querySelector(".frak-banner__title");
        const cta = container.querySelector(".frak-banner__cta");
        expect(title?.textContent).toBe("Open in your browser");
        expect(cta?.textContent).toBe("Open browser");
    });

    it("should call redirectToExternalBrowser on in-app CTA click", async () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect />);
        const cta = container.querySelector(".frak-banner__cta");
        if (cta) fireEvent.click(cta);

        await waitFor(() => {
            expect(coreSdkMock.redirectToExternalBrowser).toHaveBeenCalledWith(
                window.location.href
            );
        });
    });

    it("should dismiss on in-app close button click", async () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect />);
        expect(container.querySelector(".frak-banner")).toBeInTheDocument();

        const closeBtn = container.querySelector(".frak-banner__close");
        if (closeBtn) fireEvent.click(closeBtn);

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeNull();
        });
    });

    it("should show placement-configured in-app text when available", () => {
        coreSdkMock.isInAppBrowser = true;
        vi.mocked(usePlacementHook.usePlacement).mockReturnValue({
            components: {
                banner: {
                    inappTitle: "Custom title",
                    inappDescription: "Custom desc",
                    inappCta: "Custom CTA",
                },
            },
        } as any);

        const { container } = render(<Banner allowInappRedirect />);
        expect(
            container.querySelector(".frak-banner__title")?.textContent
        ).toBe("Custom title");
        expect(
            container.querySelector(".frak-banner__description")?.textContent
        ).toBe("Custom desc");
        expect(container.querySelector(".frak-banner__cta")?.textContent).toBe(
            "Custom CTA"
        );
    });

    it("should render referral banner after frak:referral-success event", async () => {
        const { container } = render(<Banner />);

        // Initially not rendered
        expect(container.querySelector(".frak-banner")).toBeNull();

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        });
    });

    it("should show reward text when useReward returns a reward", async () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "10 \u20ac",
            upTo: false,
            from: false,
            plan: false,
            hasReward: true,
        });
        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            const title = container.querySelector(".frak-banner__title");
            expect(title?.textContent).toContain("10 \u20ac");
        });
    });

    it("should show fallback text when useReward returns no reward", async () => {
        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            const title = container.querySelector(".frak-banner__title");
            expect(title?.textContent).toBe("You've been referred!");
        });
    });

    describe("during a Frak promotion", () => {
        const promotion: PromotionOffer = {
            promotion: {
                code: "CHRISTMAS_26",
                name: "Christmas 2026",
                multiplier: 2,
                recipients: ["referrer", "referee"],
                startsAt: "2026-12-01T00:00:00+01:00",
                endsAt: "2027-01-01T00:00:00+01:00",
                regular: {},
            },
            amount: "10 €",
            regular: "5 €",
            isTiered: false,
        };

        async function referralBanner(ui = <Banner />) {
            vi.mocked(useRewardHook.useReward).mockReturnValue({
                reward: "10 €",
                upTo: false,
                from: false,
                plan: false,
                hasReward: true,
                promotion,
            });
            const { container } = render(ui);
            window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));
            await waitFor(() =>
                expect(
                    container.querySelector(".frak-banner__title")
                ).not.toBeNull()
            );
            return container;
        }

        it("explains the boosted amount in place of the default description", async () => {
            const container = await referralBanner();

            expect(
                container.querySelector(".frak-banner__description")
                    ?.textContent
            ).toBe(
                "Christmas special Frak doubles your rewards: 10 € instead of 5 €, until December 31."
            );
            expect(
                container.querySelector(".frak-banner__promotion")
            ).toBeNull();
        });

        it("keeps the merchant's own description and adds the notice under it", async () => {
            const container = await referralBanner(
                <Banner referralDescription="Thanks for coming!" />
            );

            expect(
                container.querySelector(".frak-banner__description")
                    ?.textContent
            ).toBe("Thanks for coming!");
            expect(
                container.querySelector(".frak-banner__promotion")?.textContent
            ).toContain("10 € instead of 5 €");
        });

        it("keeps a description set in the dashboard and adds the notice under it", async () => {
            vi.mocked(usePlacementHook.usePlacement).mockReturnValue({
                components: {
                    banner: { referralDescription: "Welcome, friend!" },
                },
            } as never);
            const container = await referralBanner();

            expect(
                container.querySelector(".frak-banner__description")
                    ?.textContent
            ).toBe("Welcome, friend!");
            expect(
                container.querySelector(".frak-banner__promotion")?.textContent
            ).toContain("10 € instead of 5 €");
        });
    });

    it("should dismiss on referral CTA click", async () => {
        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        });

        const cta = container.querySelector(".frak-banner__cta");
        if (cta) fireEvent.click(cta);

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeNull();
        });
    });

    it("should show placement-configured referral text when available", async () => {
        vi.mocked(usePlacementHook.usePlacement).mockReturnValue({
            components: {
                banner: {
                    referralTitle: "Custom referral title",
                    referralDescription: "Custom referral desc",
                    referralCta: "Custom OK",
                },
            },
        } as any);

        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(
                container.querySelector(".frak-banner__title")?.textContent
            ).toBe("Custom referral title");
            expect(
                container.querySelector(".frak-banner__description")
                    ?.textContent
            ).toBe("Custom referral desc");
            expect(
                container.querySelector(".frak-banner__cta")?.textContent
            ).toBe("Custom OK");
        });
    });

    it("should word the default title for a plan, not as a per-purchase reward", async () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "from 10 €",
            upTo: false,
            from: true,
            plan: true,
            hasReward: true,
        });
        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(
                container.querySelector(".frak-banner__title")?.textContent
            ).toBe("Earn from 10 € over your subscription");
            expect(
                container.querySelector(".frak-banner__description")
                    ?.textContent
            ).toBe(
                "Earn rewards as your subscription continues, via the Frak partner app."
            );
        });
    });

    it("should interpolate {REWARD} in configured referral text", async () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "10 €",
            upTo: false,
            from: false,
            plan: false,
            hasReward: true,
        });
        vi.mocked(usePlacementHook.usePlacement).mockReturnValue({
            components: {
                banner: {
                    referralTitle: "Earn {REWARD} on purchases",
                    referralDescription: "Claim your {REWARD} with Frak.",
                },
            },
        } as any);

        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(
                container.querySelector(".frak-banner__title")?.textContent
            ).toBe("Earn 10 € on purchases");
            expect(
                container.querySelector(".frak-banner__description")
                    ?.textContent
            ).toBe("Claim your 10 € with Frak.");
        });
    });

    it("should strip {REWARD} from configured text when no reward", async () => {
        vi.mocked(usePlacementHook.usePlacement).mockReturnValue({
            components: {
                banner: {
                    referralTitle: "Earn {REWARD} on purchases",
                },
            },
        } as any);

        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(
                container.querySelector(".frak-banner__title")?.textContent
            ).toBe("Earn  on purchases");
        });
    });

    it("should prioritize in-app mode over referral event", async () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect />);

        // Banner is already visible in in-app mode
        expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        expect(
            container.querySelector(".frak-banner__title")?.textContent
        ).toBe("Open in your browser");

        // Fire referral event — should be ignored
        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        // Still in-app mode
        await waitFor(() => {
            expect(
                container.querySelector(".frak-banner__title")?.textContent
            ).toBe("Open in your browser");
        });
    });

    it("should apply classname prop to banner element", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(
            <Banner classname="custom-class" allowInappRedirect />
        );
        const banner = container.querySelector(".frak-banner");
        expect(banner).toHaveClass("custom-class");
    });

    it("should have role=alert on the banner", () => {
        coreSdkMock.isInAppBrowser = true;

        const { container } = render(<Banner allowInappRedirect />);
        const banner = container.querySelector("[role='alert']");
        expect(banner).toBeInTheDocument();
    });

    it("should pass interaction prop to useReward", async () => {
        const { container } = render(<Banner interaction="referral" />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        });

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            "referral",
            "referee",
            undefined,
            undefined
        );
    });

    it("should pass undefined interaction to useReward by default", async () => {
        const { container } = render(<Banner />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        });

        expect(useRewardHook.useReward).toHaveBeenLastCalledWith(
            true,
            undefined,
            "referee",
            undefined,
            undefined
        );
    });

    it("should pass the rewardKind attribute to useReward", async () => {
        const { container } = render(<Banner rewardKind="subscription" />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        });

        expect(useRewardHook.useReward).toHaveBeenLastCalledWith(
            true,
            undefined,
            "referee",
            undefined,
            "subscription"
        );
    });

    it("should let the placement rewardKind win over the attribute", async () => {
        vi.mocked(usePlacementHook.usePlacement).mockReturnValue({
            rewardKind: "purchase",
        });
        const { container } = render(<Banner rewardKind="subscription" />);

        window.dispatchEvent(new Event(REFERRAL_SUCCESS_EVENT));

        await waitFor(() => {
            expect(container.querySelector(".frak-banner")).toBeInTheDocument();
        });

        expect(useRewardHook.useReward).toHaveBeenLastCalledWith(
            true,
            undefined,
            "referee",
            undefined,
            "purchase"
        );
    });
});
