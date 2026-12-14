import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { campaignStore } from "@/stores/campaignStore";
import { onboardingTourStore } from "@/stores/onboardingTourStore";

const merchant = vi.hoisted(() => ({
    provider: null as "recharge" | null | "loading",
    status: null as "connected" | "rejected" | null,
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
    Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));
vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => vi.fn(),
    useParams: () => ({}),
    useLocation: () => ({ pathname: "/m/m1/campaigns/draft/c1/goals" }),
}));
vi.mock("@/module/campaigns/hook/useSaveCampaign", () => ({
    useSaveCampaign: () => ({ isPending: false, isError: false }),
}));
vi.mock("@/module/common/hook/useActiveMerchantId", () => ({
    useActiveMerchantId: () => "m1",
}));
const useMerchant = vi.hoisted(() => vi.fn());
vi.mock("@/module/merchant/hook/useMerchant", () => ({ useMerchant }));

import * as styles from "./goalsCampaign.css";
import { GoalsCampaign } from "./index";

const REJECTED = "merchantEdit.subscriptionRejected";
const CHECKING = "campaigns.create.goals.checkingConnection";
const CONTINUE = "campaigns.create.actions.continue";
const NOT_CONNECTED =
    "campaigns.create.goals.options.subscription.notConnected";

function renderStep(
    provider: "recharge" | null | "loading",
    status: "connected" | "rejected" | null = null
) {
    merchant.provider = provider;
    merchant.status = status;
    useMerchant.mockImplementation(() => ({
        data:
            merchant.provider === "loading"
                ? undefined
                : {
                      subscriptionProvider: merchant.provider,
                      subscriptionStatus: merchant.status,
                  },
    }));
    onTestFinished(() => {
        merchant.provider = null;
        merchant.status = null;
        campaignStore.getState().reset();
    });
    return render(<GoalsCampaign />);
}

function chooseSubscriptionGoal() {
    act(() =>
        campaignStore.getState().updateDraft((d) => ({
            ...d,
            metadata: { ...d.metadata, goal: "subscription" },
        }))
    );
}

describe("GoalsCampaign subscription goal", () => {
    it("lists the subscription goal right under sales", () => {
        renderStep("recharge");

        const ids = screen.getAllByRole("radio").map((radio) => radio.id);
        expect(ids.slice(0, 2)).toEqual(["goal-sales", "goal-subscription"]);
    });

    it("locks the subscription goal with a hint until a provider is connected", () => {
        renderStep(null);

        expect(document.getElementById("goal-subscription")).toBeDisabled();
        expect(screen.getByText(NOT_CONNECTED)).toBeInTheDocument();
    });

    it("names the locked radio with its lock hint through the label", () => {
        renderStep(null);

        expect(
            screen.getByRole("radio", { name: new RegExp(NOT_CONNECTED) })
        ).toHaveAttribute("id", "goal-subscription");
    });

    it("points the locked radio at its lock hint with aria-describedby", () => {
        renderStep(null);

        const hint = screen.getByText(NOT_CONNECTED);
        expect(hint).toHaveAttribute("id", "goal-subscription-hint");
        expect(document.getElementById("goal-subscription")).toHaveAttribute(
            "aria-describedby",
            "goal-subscription-hint"
        );
    });

    it("leaves the unlocked radio without a description", () => {
        renderStep("recharge");

        expect(
            document.getElementById("goal-subscription")
        ).not.toHaveAttribute("aria-describedby");
    });

    it("refetches the merchant so a provider connected elsewhere unlocks the goal", () => {
        renderStep(null);

        expect(useMerchant).toHaveBeenCalledWith({
            merchantId: "m1",
            fresh: true,
        });
    });

    it("keeps the hint line out of the dimmed text", () => {
        renderStep(null);

        expect(screen.getByText(NOT_CONNECTED).className).not.toContain(
            styles.dimmed
        );
        expect(
            screen.getByText(
                "campaigns.create.goals.options.subscription.title"
            ).parentElement?.className
        ).toContain(styles.dimmed);
    });

    it("locks a new subscription goal, without the hint, while the merchant is loading", () => {
        renderStep("loading");

        expect(document.getElementById("goal-subscription")).toBeDisabled();
        expect(screen.queryByText(NOT_CONNECTED)).not.toBeInTheDocument();
    });

    it("keeps a chosen subscription goal from moving on while the merchant is loading", async () => {
        chooseSubscriptionGoal();
        renderStep("loading");

        expect(document.getElementById("goal-subscription")).toBeEnabled();
        expect(await screen.findByText(CHECKING)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: CONTINUE })).toBeDisabled();
    });

    it("lets a chosen subscription goal move on once a provider is confirmed", async () => {
        chooseSubscriptionGoal();
        renderStep("recharge");

        await waitFor(() =>
            expect(screen.getByRole("button", { name: CONTINUE })).toBeEnabled()
        );
        expect(screen.queryByText(CHECKING)).not.toBeInTheDocument();
    });

    it("unlocks the subscription goal once a provider is connected", () => {
        renderStep("recharge");

        expect(document.getElementById("goal-subscription")).toBeEnabled();
        expect(screen.queryByText(NOT_CONNECTED)).not.toBeInTheDocument();
    });

    it("warns that renewals are not counted when the provider token is rejected", () => {
        renderStep("recharge", "rejected");

        expect(screen.getByRole("status")).toHaveTextContent(REJECTED);
    });

    it("keeps the subscription goal selectable while the provider token is rejected", () => {
        renderStep("recharge", "rejected");

        expect(document.getElementById("goal-subscription")).toBeEnabled();
        expect(screen.queryByText(NOT_CONNECTED)).not.toBeInTheDocument();
    });

    it("shows no rejection warning for a connected provider", () => {
        renderStep("recharge", "connected");

        expect(screen.queryByText(REJECTED)).not.toBeInTheDocument();
    });

    it("keeps an already chosen subscription goal selectable after a disconnect", () => {
        chooseSubscriptionGoal();
        renderStep(null);

        expect(document.getElementById("goal-subscription")).toBeEnabled();
    });

    it.each([
        ["goal-sales", "sales"],
        ["goal-subscription", "subscription"],
        ["goal-traffic", "traffic"],
        ["goal-registration", "registration"],
    ])("tells the page tour the goal when %s is selected", (id, goal) => {
        renderStep("recharge");

        fireEvent.click(document.getElementById(id) as HTMLElement);

        expect(onboardingTourStore.getState().variants.goal).toBe(goal);
    });

    it("clears the tour goal when the step unmounts", () => {
        const { unmount } = renderStep("recharge");
        fireEvent.click(
            document.getElementById("goal-subscription") as HTMLElement
        );
        expect(onboardingTourStore.getState().variants.goal).toBe(
            "subscription"
        );

        unmount();

        expect(onboardingTourStore.getState().variants.goal).toBeUndefined();
    });
});
