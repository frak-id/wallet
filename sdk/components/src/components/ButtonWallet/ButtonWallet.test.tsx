import * as coreSdk from "@frak-labs/core-sdk";
import { fireEvent, render, screen } from "@testing-library/preact";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as sharingPageUtils from "@/actions/sharingPage";
import * as useClientReadyHook from "@/hooks/useClientReady";
import * as useRewardHook from "@/hooks/useReward";
import { ButtonWallet } from "./ButtonWallet";

vi.mock("@/actions/sharingPage", () => ({
    openSharingPage: vi.fn(),
}));

vi.mock("@/utils/browser/safeVibrate", () => ({
    safeVibrate: vi.fn(),
}));

vi.mock("@/hooks/useClientReady", () => ({
    useClientReady: vi.fn(() => ({
        shouldRender: true,
        isHidden: false,
        isClientReady: true,
    })),
}));

vi.mock("@/hooks/useReward", () => ({
    useReward: vi.fn(() => ({ reward: undefined })),
}));

// Tests mutate vi.mock state for shared hooks and window globals, so they
// depend on the workspace's in-file sequential execution.
describe("ButtonWallet", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: true,
        });
        window.FrakSetup.modalWalletConfig = {
            metadata: {
                position: "right",
            },
        };
    });

    it("should render with default props", () => {
        render(<ButtonWallet />);
        const button = screen.getByRole("button", {
            name: "Share and earn rewards",
        });
        expect(button).toBeInTheDocument();
    });

    it("should apply custom classname", () => {
        const { container } = render(<ButtonWallet classname="custom-class" />);
        const button = container.querySelector("button");
        expect(button).toHaveClass("custom-class");
    });

    it("should render nothing when config is not resolved", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: false,
            isHidden: false,
            isClientReady: false,
        });

        const { container } = render(<ButtonWallet />);
        expect(container.querySelector("button")).toBeNull();
    });

    it("should render nothing when SDK is hidden", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: true,
            isClientReady: true,
        });

        const { container } = render(<ButtonWallet />);
        expect(container.querySelector("button")).toBeNull();
    });

    it("should open the sharing page on click", () => {
        render(<ButtonWallet />);
        const button = screen.getByRole("button", {
            name: "Share and earn rewards",
        });

        fireEvent.click(button);

        expect(sharingPageUtils.openSharingPage).toHaveBeenCalledTimes(1);
        expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
            "share_button",
            undefined,
            undefined,
            { rewardKind: undefined }
        );
    });

    it("should report share_button_clicked on click", () => {
        // Both tags open the sharing page now, so the wallet button must
        // report the click too or the sharing funnel loses its origin.
        render(<ButtonWallet placement="hero" />);

        fireEvent.click(
            screen.getByRole("button", { name: "Share and earn rewards" })
        );

        expect(coreSdk.trackEvent).toHaveBeenCalledWith(
            expect.anything(),
            "share_button_clicked",
            {
                placement: "hero",
                target_interaction: undefined,
                has_reward: false,
                click_action: "sharing-page",
            }
        );
    });

    it("should report share_button_impression once the button renders", () => {
        render(<ButtonWallet placement="hero" />);

        expect(coreSdk.trackEvent).toHaveBeenCalledWith(
            expect.anything(),
            "share_button_impression",
            {
                placement: "hero",
                target_interaction: undefined,
                has_reward: false,
            }
        );
    });

    it("should not report share_button_impression while the SDK is hidden", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: true,
            isClientReady: true,
        });

        render(<ButtonWallet />);

        expect(coreSdk.trackEvent).not.toHaveBeenCalledWith(
            expect.anything(),
            "share_button_impression",
            expect.anything()
        );
    });

    it("should display reward when useReward is true and reward is available", () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "10 eur",
            upTo: false,
            from: false,
            plan: false,
            hasReward: true,
        });

        render(<ButtonWallet useReward />);
        const button = screen.getByRole("button", {
            name: "Share and earn rewards",
        });
        expect(button).toHaveTextContent("10 eur");
    });

    it('should stack a plan ceiling\'s "up to" over its figure in the badge', () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "jusqu’à 30 €",
            upTo: true,
            from: false,
            plan: true,
            hasReward: true,
        });

        const { container } = render(<ButtonWallet useReward />);

        const badge = container.querySelector(".reward");
        expect(badge).toHaveClass("reward--up-to");
        expect(badge?.querySelector(".reward__up-to")).toHaveTextContent(
            "jusqu’à"
        );
        expect(badge).toHaveAttribute("aria-label", "jusqu’à 30 €");
    });

    it('should stack a plan floor\'s "from" over its figure in the badge', () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "à partir de 10 €",
            upTo: false,
            from: true,
            plan: true,
            hasReward: true,
        });

        const { container } = render(<ButtonWallet useReward />);

        const badge = container.querySelector(".reward");
        expect(badge).toHaveClass("reward--up-to");
        expect(badge?.querySelector(".reward__up-to")).toHaveTextContent(
            "à partir de"
        );
        expect(badge).toHaveAttribute("aria-label", "à partir de 10 €");
    });

    it("should let a stacked badge grow to its longest line instead of clipping it", () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "à partir de 10 €",
            upTo: false,
            from: true,
            plan: true,
            hasReward: true,
        });

        const { container } = render(<ButtonWallet useReward />);

        expect(container.querySelector("style")?.textContent).toMatch(
            /\.reward--up-to\s*{[^}]*min-width:\s*max-content/
        );
    });

    it("should not display reward when useReward is false", () => {
        // When useReward is false, shouldUseReward is still true (checks !== undefined)
        // Ensure the mock returns an undefined reward
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: undefined,
            upTo: false,
            from: false,
            plan: false,
            hasReward: false,
        });
        render(<ButtonWallet useReward={false} />);
        const button = screen.getByRole("button", {
            name: "Share and earn rewards",
        });
        expect(button.textContent).not.toContain("eur");
    });

    it("should render disabled button when client is not ready", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: false,
        });

        const { container } = render(<ButtonWallet />);
        const button = container.querySelector("button");
        expect(button).toBeInTheDocument();
        expect(button).toBeDisabled();
    });

    it("should request the reward before the client is ready", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: false,
        });

        render(<ButtonWallet useReward />);

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            undefined,
            undefined,
            undefined,
            undefined
        );
    });

    it("should pass targetInteraction to useReward hook", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: true,
        });
        render(
            <ButtonWallet
                useReward
                targetInteraction="custom.customerMeeting"
            />
        );

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            "custom.customerMeeting",
            undefined,
            undefined,
            undefined
        );
    });

    it("should pass rewardKind to useReward and the sharing page", () => {
        render(<ButtonWallet useReward rewardKind="purchase" />);

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            undefined,
            undefined,
            undefined,
            "purchase"
        );

        fireEvent.click(screen.getByRole("button"));

        expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
            "share_button",
            undefined,
            undefined,
            { rewardKind: "purchase" }
        );
    });

    it("should use left position when configured", () => {
        window.FrakSetup.modalWalletConfig = {
            metadata: {
                position: "left",
            },
        };

        const { container } = render(<ButtonWallet />);
        const button = container.querySelector("button");
        // The button should have the left position class
        expect(button).toBeInTheDocument();
    });

    it("should use right position by default", () => {
        window.FrakSetup.modalWalletConfig = {
            metadata: {
                position: "right",
            },
        };

        const { container } = render(<ButtonWallet />);
        const button = container.querySelector("button");
        expect(button).toBeInTheDocument();
    });
});
