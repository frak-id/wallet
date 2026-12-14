import { Input as DSInput } from "@frak-labs/design-system/components/Input";
import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { campaignStore } from "@/stores/campaignStore";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
    }),
}));

vi.mock("@/module/campaigns/hook/useCampaignCurrencyGlyph", () => ({
    useCampaignCurrencyGlyph: () => "€",
}));

import {
    BudgetCapField,
    type BudgetFormValues,
    budgetContinueHintKey,
    PlanBudgetNotice,
    UncappedPercentNotice,
} from "./index";

function Harness({
    period = "global",
}: {
    period?: BudgetFormValues["period"];
}) {
    const form = useForm<BudgetFormValues>({
        defaultValues: { period, amount: 0 },
        mode: "onChange",
    });

    return (
        <form onSubmit={form.handleSubmit(() => {})}>
            <BudgetCapField control={form.control} />
            <button type="submit">submit</button>
        </form>
    );
}

describe("BudgetCapField (WizardFieldCard label + hint delegated to DS InputNumber)", () => {
    it("associates the DS control's own label to the control (accessible name)", () => {
        render(<Harness />);

        const input = screen.getByLabelText(
            "campaigns.create.budget.cap.label"
        );
        expect(input).toBeInTheDocument();
        const label = screen.getByText("campaigns.create.budget.cap.label");
        expect(label.tagName).toBe("LABEL");
        expect(label).toHaveAttribute("for", input.id);
    });

    it("hides the native number spinner through the design-system variant", () => {
        const { unmount } = render(
            <DSInput
                variant="bare"
                spinner="hidden"
                type="number"
                aria-label="reference"
            />
        );
        const reference = screen.getByLabelText("reference").classList;
        unmount();

        render(<Harness />);

        expect(
            screen.getByLabelText("campaigns.create.budget.cap.label")
        ).toHaveClass(...reference);
    });

    it("renders the hint, associated via aria-describedby", () => {
        render(<Harness />);

        expect(
            screen.getByText("campaigns.create.budget.cap.hint")
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText("campaigns.create.budget.cap.label")
        ).toHaveAccessibleDescription("campaigns.create.budget.cap.hint");
    });

    it("shows the per-period hint when the budget resets each day", () => {
        render(<Harness period="daily" />);

        expect(
            screen.getByText("campaigns.create.budget.cap.hintDaily")
        ).toBeInTheDocument();
        expect(
            screen.queryByText("campaigns.create.budget.cap.hint")
        ).not.toBeInTheDocument();
    });

    it("renders exactly one label — the DS control's, not a second WizardFieldCard header", () => {
        const { container } = render(<Harness />);

        expect(container.querySelectorAll("label")).toHaveLength(1);
    });

    it("places the hint directly under the control, above the FieldError (intentional reorder)", async () => {
        render(<Harness />);

        const input = screen.getByLabelText(
            "campaigns.create.budget.cap.label"
        );
        // FieldError renders null until there's a message, so trigger the
        // required error, then assert the full DOM order:
        // control → hint → FieldError.
        fireEvent.change(input, { target: { value: "5" } });
        fireEvent.change(input, { target: { value: "" } });
        fireEvent.blur(input);
        fireEvent.click(screen.getByRole("button", { name: "submit" }));
        const error = await screen.findByText(
            "campaigns.create.budget.cap.required"
        );
        const hint = screen.getByText("campaigns.create.budget.cap.hint");

        // input precedes hint
        expect(
            hint.compareDocumentPosition(input) &
                Node.DOCUMENT_POSITION_PRECEDING
        ).toBeTruthy();
        // hint precedes the FieldError message
        expect(
            error.compareDocumentPosition(hint) &
                Node.DOCUMENT_POSITION_PRECEDING
        ).toBeTruthy();
    });

    it("shows the FieldError once the required field is touched and submitted as 0", async () => {
        render(<Harness />);

        const input = screen.getByLabelText(
            "campaigns.create.budget.cap.label"
        );
        // Dirty + touch the field (type then clear to 0) so shouldShowError
        // lets the required-validation error through, then submit.
        fireEvent.change(input, { target: { value: "5" } });
        fireEvent.change(input, { target: { value: "" } });
        fireEvent.blur(input);
        fireEvent.click(screen.getByRole("button", { name: "submit" }));

        expect(
            await screen.findByText("campaigns.create.budget.cap.required")
        ).toBeInTheDocument();
    });
});

describe("budgetContinueHintKey", () => {
    it("asks for the amount first, even when the schedule is also missing", () => {
        expect(budgetContinueHintKey({ amount: 0 })).toBe(
            "campaigns.create.budget.continueHint.amount"
        );
    });

    it("asks for the schedule once the amount is set", () => {
        expect(budgetContinueHintKey({ amount: 500 })).toBe(
            "campaigns.create.budget.continueHint.schedule"
        );
    });

    it("points at the dates when amount and schedule are both set", () => {
        expect(
            budgetContinueHintKey({ amount: 500, scheduleMode: "range" })
        ).toBe("campaigns.create.budget.continueHint.dates");
    });
});

describe("PlanBudgetNotice", () => {
    function NoticeHarness({ amount }: { amount: number }) {
        const form = useForm<BudgetFormValues>({
            defaultValues: { period: "monthly", amount },
        });
        return <PlanBudgetNotice control={form.control} planReserve={20} />;
    }

    it("warns when the cap is below the cost of one plan", () => {
        render(<NoticeHarness amount={15} />);

        expect(
            screen.getByText(
                'campaigns.create.budget.planBelowCap {"cap":"15\u00a0€","cost":"20\u00a0€"}',
                { normalizer: (text) => text }
            )
        ).toBeInTheDocument();
    });

    it("says how many new subscribers a window covers", () => {
        render(<NoticeHarness amount={65} />);

        expect(
            screen.getByText(/campaigns\.create\.budget\.planCost .*"count":3/)
        ).toBeInTheDocument();
    });

    it("stays silent while no cap is set", () => {
        const { container } = render(<NoticeHarness amount={0} />);

        expect(container).toBeEmptyDOMElement();
    });
});

describe("UncappedPercentNotice", () => {
    function draftWith(
        maxAmount?: number,
        subscription: { stepBy?: "amount"; stepAmount?: number } = {}
    ) {
        onTestFinished(() => campaignStore.getState().reset());
        campaignStore.getState().updateDraft((draft) => ({
            ...draft,
            rule: {
                ...draft.rule,
                subscription,
                rewards: [
                    {
                        recipient: "referrer",
                        type: "token",
                        amountType: "percentage",
                        percent: 10,
                        percentOf: "purchase_amount",
                        cycles: { from: 2, to: 5 },
                        ...(maxAmount === undefined ? {} : { maxAmount }),
                    },
                ],
            },
        }));
    }

    it("warns when a plan step pays a percentage with no maximum", () => {
        draftWith();
        render(<UncappedPercentNotice />);

        expect(
            screen.getByText("campaigns.create.budget.uncappedPercent")
        ).toBeInTheDocument();
    });

    it("stays silent once the percentage has a maximum", () => {
        draftWith(20);
        const { container } = render(<UncappedPercentNotice />);

        expect(container).toBeEmptyDOMElement();
    });

    it("stays silent on the exact later steps of an amount plan", () => {
        draftWith(undefined, { stepBy: "amount", stepAmount: 30 });
        const { container } = render(<UncappedPercentNotice />);

        expect(container).toBeEmptyDOMElement();
    });
});
