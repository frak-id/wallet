import * as coreSdk from "@frak-labs/core-sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as sharingPageUtils from "@/actions/sharingPage";
import * as useClientReadyHook from "@/hooks/useClientReady";
import * as useLangHook from "@/hooks/useLang";
import * as useRewardHook from "@/hooks/useReward";
import { ButtonShare } from "./ButtonShare";

// Mock the hooks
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

vi.mock("@/hooks/useLang", () => ({
    useLang: vi.fn(() => "en"),
}));

vi.mock("@/actions/sharingPage", () => ({
    openSharingPage: vi.fn(),
}));

// Tests mutate vi.mock state for shared hooks and window globals, so they
// depend on the workspace's in-file sequential execution.
describe("ButtonShare", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Reset mocks to default state
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: true,
        });
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: undefined,
            upTo: false,
            from: false,
            plan: false,
            hasReward: false,
        });
        vi.mocked(useLangHook.useLang).mockReturnValue("en");
    });

    it("should render with default props", () => {
        render(<ButtonShare />);
        const button = screen.getByRole("button");
        // Default now mirrors the dashboard's first preset (carries {REWARD});
        // with no reward resolved the placeholder is stripped.
        expect(button).toHaveTextContent("Share & earn !");
    });

    it("should render the localized default text for the resolved language", () => {
        vi.mocked(useLangHook.useLang).mockReturnValue("fr");
        render(<ButtonShare />);
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Partagez et gagnez !");
    });

    it("should prefer an explicit text prop over the localized default", () => {
        vi.mocked(useLangHook.useLang).mockReturnValue("fr");
        render(<ButtonShare text="Custom share text" />);
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Custom share text");
    });

    it("should render with custom text", () => {
        render(<ButtonShare text="Custom share text" />);
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Custom share text");
    });

    it("should apply custom classname", () => {
        const { container } = render(<ButtonShare classname="custom-class" />);
        const button = container.querySelector("button");
        expect(button).toHaveClass("custom-class");
    });

    it("should render nothing when config is not resolved", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: false,
            isHidden: false,
            isClientReady: false,
        });

        const { container } = render(<ButtonShare />);
        expect(container.querySelector("button")).not.toBeInTheDocument();
    });

    it("should render nothing when SDK is hidden", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: true,
            isClientReady: true,
        });

        const { container } = render(<ButtonShare />);
        expect(container.querySelector("button")).not.toBeInTheDocument();
    });

    it("should substitute {REWARD} placeholder when reward is available", () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "10 eur",
            upTo: false,
            from: false,
            plan: false,
            hasReward: true,
        });

        render(<ButtonShare text="Earn up to {REWARD}!" />);
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Earn up to 10 eur!");
    });

    it.each([
        [
            "en",
            "Share and earn up to {REWARD}!",
            "up to 30 €",
            "Share and earn up to 30 €!",
        ],
        [
            "en",
            "Share and earn Up To {REWARD}!",
            "up to 30 €",
            "Share and earn Up To 30 €!",
        ],
        [
            "en",
            "Share and earn {REWARD}!",
            "up to 30 €",
            "Share and earn up to 30 €!",
        ],
        [
            "fr",
            "Partagez et gagnez jusqu'à {REWARD} !",
            "jusqu’à 30 €",
            "Partagez et gagnez jusqu'à 30 € !",
        ],
        [
            "fr",
            "Partagez et gagnez jusqu’à {REWARD} !",
            "jusqu’à 30 €",
            "Partagez et gagnez jusqu’à 30 € !",
        ],
        [
            "fr",
            "Partagez et gagnez {REWARD} !",
            "jusqu’à 30 €",
            "Partagez et gagnez jusqu’à 30 € !",
        ],
    ] as const)(
        "words a plan ceiling once in %s: %s",
        (lang, text, reward, expected) => {
            vi.mocked(useLangHook.useLang).mockReturnValue(lang);
            vi.mocked(useRewardHook.useReward).mockReturnValue({
                reward,
                upTo: true,
                from: false,
                plan: true,
                hasReward: true,
            });

            render(<ButtonShare text={text} />);

            expect(screen.getByRole("button")).toHaveTextContent(expected);
        }
    );

    it.each([
        [
            "en",
            "Share and earn {REWARD}!",
            "from 10 €",
            "Share and earn from 10 €!",
        ],
        [
            "en",
            "Share and earn up to {REWARD}!",
            "from 10 €",
            "Share and earn from 10 €!",
        ],
        [
            "fr",
            "Partagez et gagnez jusqu’à {REWARD} !",
            "à partir de 10 €",
            "Partagez et gagnez à partir de 10 € !",
        ],
    ] as const)(
        "words a plan floor, never a ceiling, in %s: %s",
        (lang, text, reward, expected) => {
            vi.mocked(useLangHook.useLang).mockReturnValue(lang);
            vi.mocked(useRewardHook.useReward).mockReturnValue({
                reward,
                upTo: false,
                from: true,
                plan: true,
                hasReward: true,
            });

            render(<ButtonShare text={text} />);

            expect(screen.getByRole("button")).toHaveTextContent(expected);
        }
    );

    it("should use noRewardText when {REWARD} placeholder is present but no reward is available", () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: undefined,
            upTo: false,
            from: false,
            plan: false,
            hasReward: false,
        });

        render(
            <ButtonShare
                text="Earn up to {REWARD}!"
                noRewardText="Share and earn!"
            />
        );
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Share and earn!");
    });

    it("should strip {REWARD} placeholder when no reward and no noRewardText", () => {
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: undefined,
            upTo: false,
            from: false,
            plan: false,
            hasReward: false,
        });

        render(<ButtonShare text="Earn up to {REWARD}!" />);
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Earn up to !");
    });

    it("should request the reward before the client is ready", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: true,
            isHidden: false,
            isClientReady: false,
        });
        vi.mocked(useRewardHook.useReward).mockReturnValue({
            reward: "10 eur",
            upTo: false,
            from: false,
            plan: false,
            hasReward: true,
        });

        render(<ButtonShare text="Earn up to {REWARD}!" />);

        expect(screen.getByRole("button")).toHaveTextContent(
            "Earn up to 10 eur!"
        );
        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            undefined,
            undefined,
            undefined,
            undefined
        );
    });

    it("should not request the reward before the SDK config is known", () => {
        vi.mocked(useClientReadyHook.useClientReady).mockReturnValue({
            shouldRender: false,
            isHidden: false,
            isClientReady: false,
        });

        render(<ButtonShare text="Earn up to {REWARD}!" />);

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            false,
            undefined,
            undefined,
            undefined,
            undefined
        );
    });

    it("should not fetch reward when text has no {REWARD} placeholder", () => {
        render(<ButtonShare text="Share and earn!" />);
        const button = screen.getByRole("button");
        expect(button).toHaveTextContent("Share and earn!");
        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            false,
            undefined,
            undefined,
            undefined,
            undefined
        );
    });

    it("should call openSharingPage on click by default", async () => {
        render(<ButtonShare />);
        const button = screen.getByRole("button");

        fireEvent.click(button);

        await waitFor(() => {
            expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
                "share_button",
                undefined,
                undefined,
                { products: undefined }
            );
        });
    });

    it.each(["share-modal", "embedded-wallet"])(
        "should route legacy %s clickAction to openSharingPage",
        async (legacyClickAction) => {
            render(<ButtonShare clickAction={legacyClickAction} />);
            const button = screen.getByRole("button");

            fireEvent.click(button);

            await waitFor(() => {
                expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
                    "share_button",
                    undefined,
                    undefined,
                    { products: undefined }
                );
            });
        }
    );

    it("should track event on click", () => {
        render(<ButtonShare />);
        const button = screen.getByRole("button");

        fireEvent.click(button);

        expect(coreSdk.trackEvent).toHaveBeenCalledWith(
            window.FrakSetup.client,
            "share_button_clicked",
            expect.objectContaining({
                click_action: "sharing-page",
                has_reward: false,
            })
        );
    });

    it("should report share_button_impression once the button renders", () => {
        render(<ButtonShare placement="hero" />);

        expect(coreSdk.trackEvent).toHaveBeenCalledWith(
            window.FrakSetup?.client,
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

        render(<ButtonShare />);

        expect(coreSdk.trackEvent).not.toHaveBeenCalledWith(
            expect.anything(),
            "share_button_impression",
            expect.anything()
        );
    });

    it("should pass targetInteraction to useReward hook when {REWARD} placeholder is present", () => {
        render(
            <ButtonShare
                text="Earn up to {REWARD}!"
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

    it("should forward targetInteraction to openSharingPage", async () => {
        render(<ButtonShare targetInteraction="custom.customerMeeting" />);
        const button = screen.getByRole("button");

        fireEvent.click(button);

        await waitFor(() => {
            expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
                "share_button",
                "custom.customerMeeting",
                undefined,
                { products: undefined }
            );
        });
    });

    it("should forward the sanitized products array to openSharingPage on click", async () => {
        // The array used for reward selection must also reach the sharing-page
        // RPC, not be dropped at the click boundary.
        render(
            <ButtonShare
                products={[
                    { title: "Boots", sku: "SHOE-42" },
                    { title: "" /* dropped: no usable title */ },
                ]}
            />
        );
        const button = screen.getByRole("button");

        fireEvent.click(button);

        await waitFor(() => {
            expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
                "share_button",
                undefined,
                undefined,
                { products: [{ title: "Boots", sku: "SHOE-42" }] }
            );
        });
    });
    it("should pass rewardKind to useReward and the sharing page", async () => {
        render(<ButtonShare text="Earn {REWARD}!" rewardKind="subscription" />);

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            undefined,
            undefined,
            undefined,
            "subscription"
        );

        fireEvent.click(screen.getByRole("button"));

        await waitFor(() => {
            expect(sharingPageUtils.openSharingPage).toHaveBeenCalledWith(
                "share_button",
                undefined,
                undefined,
                { products: undefined, rewardKind: "subscription" }
            );
        });
    });

    it("should ignore a rewardKind that is not a reward kind", () => {
        render(
            <ButtonShare text="Earn {REWARD}!" rewardKind={"all" as never} />
        );

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            undefined,
            undefined,
            undefined,
            undefined
        );
    });

    it("should let the placement rewardKind win over the attribute", () => {
        coreSdk.sdkConfigStore.setConfig({
            isResolved: true,
            merchantId: "merchant-1",
            placements: { hero: { rewardKind: "purchase" } },
        });

        render(
            <ButtonShare
                placement="hero"
                text="Earn {REWARD}!"
                rewardKind="subscription"
            />
        );

        expect(useRewardHook.useReward).toHaveBeenCalledWith(
            true,
            undefined,
            undefined,
            undefined,
            "purchase"
        );
        coreSdk.sdkConfigStore.clearCache();
    });
});
