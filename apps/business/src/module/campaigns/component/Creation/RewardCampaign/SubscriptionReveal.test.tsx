import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    }),
}));
vi.mock("@/module/campaigns/hook/useCampaignCurrencyGlyph", () => ({
    useCampaignCurrencyGlyph: () => "€",
}));

import { SubscriptionPeriodsReveal } from "./SubscriptionReveal";
import { fixedPeriod, subscriptionPlan, values } from "./subscription.fixtures";
import type { RewardFormValues } from "./utils";

function Harness({ defaults }: { defaults: RewardFormValues }) {
    const form = useForm<RewardFormValues>({ defaultValues: defaults });
    return (
        <>
            <SubscriptionPeriodsReveal
                control={form.control}
                setValue={form.setValue}
                model="fixed"
            />
            <button
                type="button"
                onClick={() => form.setValue("periods.0.amount.referee", 9)}
            >
                break the first split
            </button>
        </>
    );
}

const twoPeriods = subscriptionPlan({
    periods: [
        fixedPeriod(3, values(10, 6, 2)),
        fixedPeriod(6, values(10, 6, 2)),
    ],
});

describe("SubscriptionPeriodsReveal period collapse", () => {
    it("collapses a period into a one-line summary and expands it back", () => {
        render(<Harness defaults={twoPeriods} />);

        fireEvent.click(
            screen.getAllByLabelText(/periods\.collapseLabel/)[0] as HTMLElement
        );

        const summary = screen.getByText(/periods\.summary/);
        expect(summary.textContent).toContain('"ambassador":"6\u00a0€"');
        expect(summary.textContent).toContain('"referee":"2\u00a0€"');
        expect(screen.getAllByLabelText(/periods\.collapseLabel/)).toHaveLength(
            1
        );

        fireEvent.click(screen.getByLabelText(/periods\.expandLabel/));

        expect(screen.queryByText(/periods\.summary/)).toBeNull();
        expect(screen.getAllByLabelText(/periods\.collapseLabel/)).toHaveLength(
            2
        );
    });

    it("keeps a period open while its end is empty", () => {
        render(
            <Harness
                defaults={subscriptionPlan({
                    periods: [fixedPeriod("", values(10, 5, 2))],
                })}
            />
        );

        expect(screen.getByLabelText(/periods\.collapseLabel/)).toHaveProperty(
            "disabled",
            true
        );
    });

    it("keeps a period open while its split misses the pool, where the error shows", () => {
        render(
            <Harness
                defaults={subscriptionPlan({
                    periods: [
                        fixedPeriod(3, values(10, 5, 2)),
                        fixedPeriod(6, values(10, 6, 2)),
                    ],
                })}
            />
        );

        const [first, second] = screen.getAllByLabelText(
            /periods\.collapseLabel/
        );
        expect(first).toHaveProperty("disabled", true);
        expect(second).toHaveProperty("disabled", false);
    });

    it("re-opens a collapsed period whose split stops matching its pool", () => {
        render(<Harness defaults={twoPeriods} />);

        fireEvent.click(
            screen.getAllByLabelText(/periods\.collapseLabel/)[0] as HTMLElement
        );
        expect(screen.getByText(/periods\.summary/)).toBeTruthy();

        fireEvent.click(screen.getByText("break the first split"));

        expect(screen.queryByText(/periods\.summary/)).toBeNull();
        expect(screen.getAllByLabelText(/periods\.collapseLabel/)).toHaveLength(
            2
        );
    });
});
