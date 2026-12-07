import { act, fireEvent, render, screen } from "@testing-library/react";
import { Profiler } from "react";
import { useForm } from "react-hook-form";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { CampaignDraft } from "@/stores/campaignStore";
import { campaignStore } from "@/stores/campaignStore";
import { onboardingTourStore } from "@/stores/onboardingTourStore";

const merchant = vi.hoisted(() => ({
    provider: null as "recharge" | null,
    status: null as "connected" | "rejected" | null,
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string) => key,
        i18n: { language: "en" },
    }),
    Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));
vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => vi.fn(),
    useParams: () => ({}),
    useLocation: () => ({ pathname: "/m/store-1/campaigns/draft/new" }),
}));
vi.mock("@/module/campaigns/hook/useSaveCampaign", () => ({
    useSaveCampaign: () => ({ isPending: false, isError: false }),
}));
vi.mock("@/module/campaigns/hook/useCampaignCurrencyGlyph", () => ({
    useCampaignCurrencyGlyph: () => "€",
}));
vi.mock("@/module/common/hook/useActiveMerchantId", () => ({
    useActiveMerchantId: () => "m1",
}));
vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({
        data: {
            subscriptionProvider: merchant.provider,
            subscriptionStatus: merchant.status,
        },
    }),
}));

import * as rows from "../wizardRows.css";
import { CpaReveal, RecipientBox } from "./CpaReveal";
import { EligibilityField } from "./EligibilityField";
import { RewardCampaign } from "./index";
import { LockupField } from "./LockupField";
import { RewardBasisField } from "./RewardBasisField";
import * as styles from "./reward.css";
import { TierField } from "./TierCard";
import { DEFAULT_REWARD_FORM, type RewardFormValues } from "./utils";

describe("RewardCampaign store subscription", () => {
    it("does not re-render when a draft field outside the rule changes", () => {
        onTestFinished(() => campaignStore.getState().reset());
        const onRender = vi.fn();
        render(
            <Profiler id="reward" onRender={onRender}>
                <RewardCampaign />
            </Profiler>
        );
        const renders = onRender.mock.calls.length;

        act(() =>
            campaignStore
                .getState()
                .updateDraft((d) => ({ ...d, name: `${d.name}!` }))
        );

        expect(onRender).toHaveBeenCalledTimes(renders);
    });
});

function Harness() {
    const form = useForm<RewardFormValues>({
        defaultValues: DEFAULT_REWARD_FORM,
    });

    return (
        <form>
            <EligibilityField control={form.control} />
            <LockupField control={form.control} />
        </form>
    );
}

/** `useCurrencyGlyph` reads a context with a `"\u20ac"` default — no provider needed. */
function CpaRevealHarness() {
    const form = useForm<RewardFormValues>({
        defaultValues: DEFAULT_REWARD_FORM,
    });

    return (
        <form>
            <CpaReveal
                control={form.control}
                setValue={form.setValue}
                unit="amount"
                cpaName="targetCpa"
                ambName="ambassadorAmount"
                refName="refereeAmount"
                cpaLabel="campaigns.create.reward.fixed.cpaLabel"
                cpaPlaceholder="campaigns.create.reward.fixed.cpaPlaceholder"
                ambPlaceholder="campaigns.create.reward.recipient.ambassadorPlaceholder"
                refPlaceholder="campaigns.create.reward.recipient.refereePlaceholder"
                recipientHint={() =>
                    "campaigns.create.reward.fixed.percentOfPool"
                }
            />
        </form>
    );
}

describe("CpaReveal Target-CPA field (StepperField label/hint passthrough)", () => {
    it("associates the DS control's own label to the control (accessible name)", () => {
        render(<CpaRevealHarness />);

        const input = screen.getByLabelText(
            "campaigns.create.reward.fixed.cpaLabel"
        );
        expect(input).toBeInTheDocument();
        const label = screen.getByText(
            "campaigns.create.reward.fixed.cpaLabel"
        );
        expect(label.tagName).toBe("LABEL");
        expect(label).toHaveAttribute("for", input.id);
    });

    it("renders the hint, associated via aria-describedby", () => {
        render(<CpaRevealHarness />);

        expect(
            screen.getByText("campaigns.create.reward.cpa.hint")
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText("campaigns.create.reward.fixed.cpaLabel")
        ).toHaveAccessibleDescription("campaigns.create.reward.cpa.hint");
    });
});

describe("EligibilityField (StepperField label/hint passthrough)", () => {
    it("associates the DS control's own label to the control (accessible name)", () => {
        render(<Harness />);

        const input = screen.getByLabelText(
            "campaigns.create.reward.eligibility.minPurchaseLabel"
        );
        expect(input).toBeInTheDocument();
        const label = screen.getByText(
            "campaigns.create.reward.eligibility.minPurchaseLabel"
        );
        expect(label.tagName).toBe("LABEL");
        expect(label).toHaveAttribute("for", input.id);
    });

    it("renders the hint, associated via aria-describedby", () => {
        render(<Harness />);

        expect(
            screen.getByText(
                "campaigns.create.reward.eligibility.minPurchaseHint"
            )
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText(
                "campaigns.create.reward.eligibility.minPurchaseLabel"
            )
        ).toHaveAccessibleDescription(
            "campaigns.create.reward.eligibility.minPurchaseHint"
        );
    });
});

describe("LockupField (StepperField label/hint passthrough)", () => {
    it("associates the DS control's own label to the control (accessible name)", () => {
        render(<Harness />);

        const input = screen.getByLabelText(
            "campaigns.create.reward.lockup.durationLabel"
        );
        expect(input).toBeInTheDocument();
        const label = screen.getByText(
            "campaigns.create.reward.lockup.durationLabel"
        );
        expect(label.tagName).toBe("LABEL");
        expect(label).toHaveAttribute("for", input.id);
    });

    it("renders the hint, associated via aria-describedby", () => {
        render(<Harness />);

        expect(
            screen.getByText("campaigns.create.reward.lockup.durationHint")
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText(
                "campaigns.create.reward.lockup.durationLabel"
            )
        ).toHaveAccessibleDescription(
            "campaigns.create.reward.lockup.durationHint"
        );
    });

    it("does not repeat the hint in a banner above the field", () => {
        render(<Harness />);

        expect(
            screen.queryByText("campaigns.create.reward.lockup.info")
        ).not.toBeInTheDocument();
    });
});

function RecipientBoxHarness({ hint }: { hint?: string }) {
    const form = useForm<RewardFormValues>({
        defaultValues: DEFAULT_REWARD_FORM,
    });

    return (
        <form>
            <RecipientBox
                control={form.control}
                name="ambassadorAmount"
                label="campaigns.create.reward.recipient.ambassadorReward"
                unit="amount"
                placeholder="campaigns.create.reward.recipient.ambassadorPlaceholder"
                hint={hint}
            />
        </form>
    );
}

describe("RecipientBox (StepperField label/hint passthrough)", () => {
    it("associates the DS control's own label to the control (accessible name)", () => {
        render(<RecipientBoxHarness />);

        const input = screen.getByLabelText(
            "campaigns.create.reward.recipient.ambassadorReward"
        );
        expect(input).toBeInTheDocument();
        const label = screen.getByText(
            "campaigns.create.reward.recipient.ambassadorReward"
        );
        expect(label.tagName).toBe("LABEL");
        expect(label).toHaveAttribute("for", input.id);
    });

    it("renders the hint, associated via aria-describedby, only when given", () => {
        const { rerender } = render(<RecipientBoxHarness />);

        expect(
            screen.queryByText("campaigns.create.reward.fixed.percentOfPool")
        ).not.toBeInTheDocument();

        rerender(
            <RecipientBoxHarness hint="campaigns.create.reward.fixed.percentOfPool" />
        );

        expect(
            screen.getByText("campaigns.create.reward.fixed.percentOfPool")
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText(
                "campaigns.create.reward.recipient.ambassadorReward"
            )
        ).toHaveAccessibleDescription(
            "campaigns.create.reward.fixed.percentOfPool"
        );
    });
});

describe("TierField (visual label column)", () => {
    it("renders the label text above the children when label is set", () => {
        render(
            <TierField label="Basket range">
                <input aria-label="from" />
            </TierField>
        );

        expect(screen.getByText("Basket range")).toBeInTheDocument();
        expect(screen.getByLabelText("from")).toBeInTheDocument();
    });

    it("renders children with no label element when label is omitted", () => {
        const { container } = render(
            <TierField>
                <input aria-label="to" />
            </TierField>
        );

        expect(container.querySelector("label")).toBeNull();
        expect(screen.getByLabelText("to")).toBeInTheDocument();
    });

    it("applies the padded class when padding is 'm'", () => {
        const { container: padded } = render(
            <TierField label="Ambassador reward" padding="m">
                <input aria-label="amount" />
            </TierField>
        );
        const { container: unpadded } = render(
            <TierField label="Ambassador reward">
                <input aria-label="amount" />
            </TierField>
        );

        expect(padded.firstElementChild?.className.split(" ")).toContain(
            styles.tierPadded
        );
        expect(unpadded.firstElementChild?.className.split(" ")).not.toContain(
            styles.tierPadded
        );
    });
});

/**
 * The basis toggle is only rendered for a product-scoped campaign, and is
 * forced (not merely defaulted) to the matched-items basis when the scope is
 * negated — the backend rejects any other combination.
 */
function BasisHarness({ locked }: { locked: boolean }) {
    const form = useForm<RewardFormValues>({
        defaultValues: DEFAULT_REWARD_FORM,
    });
    return (
        <form>
            <RewardBasisField control={form.control} locked={locked} />
        </form>
    );
}

describe("RewardBasisField", () => {
    it("offers both bases, defaulting to the basket", () => {
        render(<BasisHarness locked={false} />);

        const basket = screen.getByRole("radio", {
            name: /basis.basket.title/,
        });
        expect(basket).toBeChecked();
        expect(basket).not.toBeDisabled();
        expect(
            screen.getByRole("radio", { name: /basis.matchedItems.title/ })
        ).not.toBeDisabled();
    });

    it("lays the radio out before the text, not split apart", () => {
        // `referralRow` is space-between (text left, switch right). Reusing it
        // for a radio-first row would push the radio and its label to opposite
        // edges.
        const { container } = render(<BasisHarness locked={false} />);

        const row = container.querySelector("label");
        expect(row?.className.split(" ")).toContain(rows.optionRow);
        expect(row?.className.split(" ")).not.toContain(styles.referralRow);
    });

    it("locks onto the matched-items basis for a negated scope", () => {
        render(<BasisHarness locked={true} />);

        const matched = screen.getByRole("radio", {
            name: /basis.matchedItems.title/,
        });
        expect(matched).toBeChecked();
        expect(matched).toBeDisabled();
        expect(
            screen.getByRole("radio", { name: /basis.basket.title/ })
        ).toBeDisabled();
        // The merchant is told why the choice is not theirs.
        expect(
            screen.getByText("campaigns.create.reward.basis.lockedNote")
        ).toBeInTheDocument();
    });
});

describe("RewardCampaign subscriptions", () => {
    const PROGRESSION = "campaigns.create.reward.subscription.stepBy.title";
    const EXCLUDE_TITLE = "campaigns.create.reward.subscription.exclude.title";
    const PERIODS = "campaigns.create.reward.subscription.periods";

    function renderStep(
        provider: "recharge" | null,
        subscription?: Record<string, never>,
        status: "connected" | "rejected" | null = null,
        rewards?: CampaignDraft["rule"]["rewards"]
    ) {
        merchant.provider = provider;
        merchant.status = status;
        onTestFinished(() => {
            merchant.provider = null;
            merchant.status = null;
            campaignStore.getState().reset();
        });
        if (subscription) {
            act(() =>
                campaignStore.getState().updateDraft((d) => ({
                    ...d,
                    rule: {
                        ...d.rule,
                        subscription,
                        ...(rewards ? { rewards } : {}),
                    },
                }))
            );
        }
        return render(<RewardCampaign />);
    }

    it("tells the page tour a stored plan is unsupported, then clears it on unmount", () => {
        const { unmount } = renderStep("recharge", {}, null, [
            {
                recipient: "referrer",
                type: "token",
                amountType: "fixed",
                amount: 5,
            },
        ]);

        expect(onboardingTourStore.getState().variants.subscriptionPlan).toBe(
            "unsupported"
        );

        unmount();

        expect(
            onboardingTourStore.getState().variants.subscriptionPlan
        ).toBeUndefined();
    });

    it("tells the page tour nothing for a supported plan", () => {
        renderStep("recharge", {});

        expect(
            onboardingTourStore.getState().variants.subscriptionPlan
        ).toBeUndefined();
    });

    it("shows the reward progression on a subscription campaign only", () => {
        const { unmount } = renderStep("recharge");
        expect(screen.queryByText(PROGRESSION)).not.toBeInTheDocument();
        unmount();

        renderStep("recharge", {});
        expect(screen.getByText(PROGRESSION)).toBeInTheDocument();
    });

    it("offers the exclude toggle on a regular sales campaign, not on a subscription one", () => {
        const { unmount } = renderStep("recharge");
        expect(screen.getByText(EXCLUDE_TITLE)).toBeInTheDocument();
        unmount();

        renderStep("recharge", {});
        expect(screen.queryByText(EXCLUDE_TITLE)).not.toBeInTheDocument();
    });

    it("hides the exclude toggle while the merchant has no provider connected", () => {
        renderStep(null);

        expect(screen.queryByText(EXCLUDE_TITLE)).not.toBeInTheDocument();
    });

    it("warns on a subscription campaign while the provider token is rejected", () => {
        renderStep("recharge", {}, "rejected");

        expect(screen.getByRole("status")).toHaveTextContent(
            "merchantEdit.subscriptionRejected"
        );
    });

    it("keeps the rejection warning off a regular sales campaign", () => {
        renderStep("recharge", undefined, "rejected");

        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("keeps the tiered model off a subscription campaign", () => {
        renderStep("recharge", {});

        expect(document.getElementById("model-tiered")).toBeDisabled();
        expect(document.getElementById("model-fixed")).toBeEnabled();
    });

    it("starts with one period for the whole plan and adds one per click", () => {
        renderStep("recharge", {});
        fireEvent.click(document.getElementById("model-fixed") as HTMLElement);

        expect(
            screen.getByText(`${PERIODS}.title.cycle.all`)
        ).toBeInTheDocument();
        expect(
            screen.getAllByLabelText(
                "campaigns.create.reward.fixed.cpaLabelReward"
            )
        ).toHaveLength(1);

        fireEvent.click(screen.getByRole("button", { name: `${PERIODS}.add` }));

        expect(
            screen.getAllByLabelText(
                "campaigns.create.reward.fixed.cpaLabelReward"
            )
        ).toHaveLength(2);
        expect(
            screen.getByRole("button", { name: `${PERIODS}.remove` })
        ).toBeInTheDocument();
    });

    it("names the referral and exclude switches after their titles", () => {
        renderStep("recharge");

        expect(
            screen.getByRole("switch", {
                name: "campaigns.create.reward.campaignType.referral.title",
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("switch", { name: EXCLUDE_TITLE })
        ).toBeInTheDocument();
    });

    it("names the progression radio group", () => {
        renderStep("recharge", {});

        expect(
            screen.getByRole("radiogroup", { name: PROGRESSION })
        ).toBeInTheDocument();
    });

    it("names the read-only first step after its visible label", () => {
        renderStep("recharge", {});
        fireEvent.click(document.getElementById("model-fixed") as HTMLElement);

        const from = screen.getByLabelText(`${PERIODS}.range.cycle`);

        expect(from).toBeDisabled();
        expect(from).toHaveValue("1");
    });

    it("tells the merchant when a progression drops percentages back to fixed amounts", () => {
        const notice =
            "campaigns.create.reward.subscription.stepBy.modelFallback";
        renderStep("recharge", {});
        fireEvent.click(
            document.getElementById("model-percentage") as HTMLElement
        );
        expect(screen.queryByText(notice)).not.toBeInTheDocument();

        fireEvent.click(
            document.getElementById("step-by-duration") as HTMLElement
        );

        expect(screen.getByText(notice)).toBeInTheDocument();
        expect(document.getElementById("model-fixed")).toBeChecked();

        fireEvent.click(
            document.getElementById("step-by-cycle") as HTMLElement
        );

        expect(screen.getByText(notice)).toBeInTheDocument();

        fireEvent.click(
            document.getElementById("model-percentage") as HTMLElement
        );

        expect(screen.queryByText(notice)).not.toBeInTheDocument();
    });

    it("says what a percentage means once the progression moves to the amount paid", () => {
        const stepBy = "campaigns.create.reward.subscription.stepBy";
        renderStep("recharge", {});
        fireEvent.click(
            document.getElementById("model-percentage") as HTMLElement
        );

        fireEvent.click(
            document.getElementById("step-by-amount") as HTMLElement
        );
        expect(
            screen.getByText(`${stepBy}.percentFirstThenStep`)
        ).toBeInTheDocument();

        fireEvent.click(
            document.getElementById("step-by-cycle") as HTMLElement
        );
        expect(screen.getByText(`${stepBy}.percentEach`)).toBeInTheDocument();
    });

    it("gives the reason a model is unavailable as text, not only in a tooltip", () => {
        renderStep("recharge", {});

        expect(
            screen.getByText(
                "campaigns.create.reward.subscription.tieredUnavailable"
            )
        ).toBeInTheDocument();
        expect(
            document.getElementById("model-tiered")
        ).toHaveAccessibleDescription(
            "campaigns.create.reward.subscription.tieredUnavailable"
        );
    });

    describe("period editing", () => {
        const toFields = () =>
            screen.getAllByLabelText(`${PERIODS}.toLabel.cycle`);

        function startOnePeriod(lastStep: string) {
            renderStep("recharge", {});
            fireEvent.click(
                document.getElementById("model-fixed") as HTMLElement
            );
            fireEvent.change(toFields()[0], { target: { value: lastStep } });
        }

        it("splits the last period in two when a period is added", () => {
            startOnePeriod("24");

            fireEvent.click(
                screen.getByRole("button", { name: `${PERIODS}.add` })
            );

            expect(
                toFields().map((field) => (field as HTMLInputElement).value)
            ).toEqual(["12", "24"]);
        });

        it("disables adding a period when the last one is a single step", () => {
            startOnePeriod("1");

            expect(
                screen.getByRole("button", { name: `${PERIODS}.add` })
            ).toBeDisabled();
        });

        it("ends the last period on the last plan step in one click", () => {
            startOnePeriod("3");

            fireEvent.click(
                screen.getByRole("button", { name: `${PERIODS}.untilEnd` })
            );

            expect((toFields()[0] as HTMLInputElement).value).toBe("24");
            expect(
                screen.queryByRole("button", { name: `${PERIODS}.untilEnd` })
            ).not.toBeInTheDocument();
        });
    });

    describe("subscription field errors", () => {
        const INACTIVITY = "campaigns.create.reward.subscription.inactivity";

        it("flags an inactivity window outside 1 to 365 days", () => {
            renderStep("recharge", {});
            const field = screen.getByLabelText(`${INACTIVITY}.label`);
            expect(screen.queryByText(`${INACTIVITY}.error`)).toBeNull();

            fireEvent.change(field, { target: { value: "400" } });

            expect(screen.getByText(`${INACTIVITY}.error`)).toBeInTheDocument();

            fireEvent.change(field, { target: { value: "30" } });

            expect(screen.queryByText(`${INACTIVITY}.error`)).toBeNull();
        });

        it("flags a missing step amount on an amount progression", () => {
            renderStep("recharge", {});
            fireEvent.click(
                document.getElementById("step-by-amount") as HTMLElement
            );
            const field = screen.getByLabelText(
                "campaigns.create.reward.subscription.stepAmount.label"
            );

            fireEvent.change(field, { target: { value: "5" } });
            fireEvent.change(field, { target: { value: "" } });
            fireEvent.blur(field);

            expect(
                screen.getByText(
                    "campaigns.create.reward.subscription.stepAmount.error"
                )
            ).toBeInTheDocument();
        });
    });
});
