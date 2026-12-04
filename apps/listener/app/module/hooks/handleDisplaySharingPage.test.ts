import { afterEach, describe, expect, it, vi } from "vitest";
import type { UIRequest } from "@/ui/ListenerUiProvider";

vi.mock("@frak-labs/wallet-shared/common/analytics", () => ({
    trackEvent: vi.fn(),
}));

const { resolvingContextStore } = await import(
    "@/module/stores/resolvingContextStore"
);
const { uiBus } = await import("@/uiBus");
const { handleDisplaySharingPage } = await import(
    "./useDisplaySharingPageListener.impl"
);

type Params = Parameters<typeof handleDisplaySharingPage>[0];

async function requestFor(
    request: Params[0],
    placementId?: string
): Promise<UIRequest> {
    const setRequest = vi.fn();
    const pending = handleDisplaySharingPage(
        [request, { name: "Acme" }, placementId] as Params,
        { setRequest, isLatest: uiBus.claim() }
    );
    await vi.waitFor(() => expect(setRequest).toHaveBeenCalledTimes(1));
    const displayed: UIRequest = setRequest.mock.calls[0][0];
    if (displayed.type !== "sharing") throw new Error("expected sharing");
    await displayed.emitter({ result: { action: "dismissed" } });
    await pending;
    return displayed;
}

afterEach(() => {
    resolvingContextStore.setState({ backendSdkConfig: undefined });
});

describe("handleDisplaySharingPage reward kind", () => {
    it("hands the caller's reward kind to the request", async () => {
        const displayed = await requestFor({
            metadata: { rewardKind: "subscription" },
        });

        expect(displayed.rewardKind).toBe("subscription");
    });

    it("lets the placement's reward kind win over the caller's", async () => {
        resolvingContextStore.setState({
            backendSdkConfig: {
                placements: { hero: { rewardKind: "purchase" } },
            } as never,
        });

        const displayed = await requestFor(
            { metadata: { rewardKind: "subscription" } },
            "hero"
        );

        expect(displayed.rewardKind).toBe("purchase");
    });

    it("drops a value that is not a reward kind", async () => {
        const displayed = await requestFor({
            metadata: { rewardKind: "everything" as never },
        });

        expect(displayed.rewardKind).toBeUndefined();
    });
});
