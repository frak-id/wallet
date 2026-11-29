import type { SdkConfig } from "@frak-labs/backend-elysia/domain/merchant";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const state = vi.hoisted(() => ({
    subscriptionProvider: null as string | null,
}));
const editSdkConfig = vi.fn().mockResolvedValue(undefined);

vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({
        data: {
            name: "Acme",
            subscriptionProvider: state.subscriptionProvider,
        },
    }),
}));
vi.mock("@/module/merchant/hook/useMerchantUpdate", () => ({
    useMerchantUpdate: () => ({ mutateAsync: editSdkConfig, isSuccess: false }),
}));

import { CustomizeSaveProvider } from "../saveRegistry";
import { PlacementCustomization } from "./PlacementCustomization";

const KIND = "customize.components.rewardKind.label";

beforeAll(() => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
});

function renderPlacement(sdkConfig: SdkConfig) {
    const sections = new Map<string, () => Promise<void>>();
    render(
        <QueryClientProvider client={new QueryClient()}>
            <CustomizeSaveProvider
                value={{
                    registerSection: (key, submit) => {
                        sections.set(key, submit);
                        return () => sections.delete(key);
                    },
                    onDirtyChange: () => {},
                }}
            >
                <PlacementCustomization
                    merchantId="merchant-1"
                    placementId="home"
                    sdkConfig={sdkConfig}
                    shopName="Acme"
                    placementSelector={null}
                    onDelete={() => {}}
                />
            </CustomizeSaveProvider>
        </QueryClientProvider>
    );
    return sections;
}

async function save(sections: Map<string, () => Promise<void>>) {
    await act(async () => {
        await sections.get("placement-home-settings")?.();
    });
    return editSdkConfig.mock.calls.at(-1)?.[0].placements.home;
}

describe("placement reward kind", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        state.subscriptionProvider = null;
    });

    it("is hidden for a store with no subscription provider", () => {
        renderPlacement({ placements: { home: {} } });

        expect(screen.queryByText(KIND)).toBeNull();
    });

    it("is offered once a subscription provider is connected", () => {
        state.subscriptionProvider = "recharge";
        renderPlacement({ placements: { home: {} } });

        expect(screen.getByText(KIND)).toBeTruthy();
        expect(screen.getByTestId("reward-kind-all")).toBeTruthy();
        expect(screen.getByTestId("reward-kind-subscription")).toBeTruthy();
        expect(screen.getByTestId("reward-kind-purchase")).toBeTruthy();
    });

    it("stays editable when a choice was saved before the provider left", () => {
        renderPlacement({ placements: { home: { rewardKind: "purchase" } } });

        expect(screen.getByText(KIND)).toBeTruthy();
    });

    it("saves the chosen kind on the placement, next to its other settings", async () => {
        state.subscriptionProvider = "recharge";
        const sections = renderPlacement({
            placements: { home: { targetInteraction: "purchase" } },
        });

        fireEvent.mouseDown(screen.getByTestId("reward-kind-subscription"));
        fireEvent.click(screen.getByTestId("reward-kind-subscription"));

        const placement = await save(sections);
        expect(placement.rewardKind).toBe("subscription");
        expect(placement.targetInteraction).toBe("purchase");
    });

    it("drops the kind when the choice goes back to all rewards", async () => {
        state.subscriptionProvider = "recharge";
        const sections = renderPlacement({
            placements: { home: { rewardKind: "purchase" } },
        });

        fireEvent.mouseDown(screen.getByTestId("reward-kind-all"));
        fireEvent.click(screen.getByTestId("reward-kind-all"));

        const placement = await save(sections);
        expect(placement).not.toHaveProperty("rewardKind", "purchase");
        expect(placement.rewardKind).toBeUndefined();
    });
});
