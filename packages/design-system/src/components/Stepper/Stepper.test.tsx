import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Stepper, type StepperProps, type StepperStep } from ".";

const steps: StepperStep[] = [
    { title: "Campaign basics", description: "Name, merchant & currency" },
    { title: "Goals", description: "What action triggers rewards" },
    {
        title: "Territory & categories",
        description: "Countries & Ad categories",
    },
];

const stepLabel: StepperProps["stepLabel"] = ({ number, title, status }) =>
    `Step ${number}: ${title}, ${status}`;

function renderStepper(props: Partial<StepperProps> & { activeStep: number }) {
    return render(<Stepper steps={steps} stepLabel={stepLabel} {...props} />);
}

describe("Stepper", () => {
    it("renders every step title and description", () => {
        const { getByText } = renderStepper({ activeStep: 0 });
        for (const s of steps) {
            expect(getByText(s.title)).toBeTruthy();
            if (s.description) expect(getByText(s.description)).toBeTruthy();
        }
    });

    it("names each step with the caller's stepLabel", () => {
        const { getByLabelText } = renderStepper({
            activeStep: 1,
            stepLabel: ({ number, title, status }) =>
                `Étape ${number} : ${title}, ${status}`,
        });
        expect(
            getByLabelText("Étape 1 : Campaign basics, completed")
        ).toBeTruthy();
        expect(getByLabelText("Étape 2 : Goals, current")).toBeTruthy();
        expect(
            getByLabelText("Étape 3 : Territory & categories, upcoming")
        ).toBeTruthy();
    });

    it("marks the active step with aria-current", () => {
        const { getByLabelText } = renderStepper({ activeStep: 1 });
        const active = getByLabelText(/Goals, current/);
        expect(active.getAttribute("aria-current")).toBe("step");
    });

    it("labels steps before the active one as completed", () => {
        const { getByLabelText } = renderStepper({ activeStep: 2 });
        expect(getByLabelText(/Campaign basics, completed/)).toBeTruthy();
        expect(getByLabelText(/Goals, completed/)).toBeTruthy();
    });

    it("labels steps after the active one as upcoming", () => {
        const { getByLabelText } = renderStepper({ activeStep: 0 });
        expect(getByLabelText(/Goals, upcoming/)).toBeTruthy();
    });

    it("makes completed steps clickable when onStepClick is provided", () => {
        const onStepClick = vi.fn();
        const { getByLabelText } = renderStepper({
            activeStep: 2,
            onStepClick,
        });
        const completed = getByLabelText(/Campaign basics, completed/);
        expect(completed.tagName).toBe("BUTTON");
        fireEvent.click(completed);
        expect(onStepClick).toHaveBeenCalledWith(0);
    });

    it("does not make the active step clickable", () => {
        const { getByLabelText } = renderStepper({
            activeStep: 1,
            onStepClick: vi.fn(),
        });
        const active = getByLabelText(/Goals, current/);
        expect(active.tagName).not.toBe("BUTTON");
    });

    it("forwards className to the root list", () => {
        const { container } = renderStepper({
            activeStep: 0,
            className: "custom",
        });
        expect(container.querySelector("ol.custom")).toBeTruthy();
    });
});
