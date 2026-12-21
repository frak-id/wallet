import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    }),
}));

import {
    fixedPeriod,
    subscriptionPlan,
    values,
} from "../RewardCampaign/subscription.fixtures";
import { SubscriptionRewardRows } from "./SubscriptionRewardRows";

const KEY = "campaigns.create.validation.subscription";
const WHEN = "campaigns.create.reward.subscription.periods.when";

describe("SubscriptionRewardRows", () => {
    it("passes each side of the plan split on its own", () => {
        render(
            <SubscriptionRewardRows
                reward={subscriptionPlan({
                    periods: [fixedPeriod(3, values(10, 5, 2))],
                })}
                currencyGlyph="€"
            />
        );

        const split = screen.getByText(/planCpaSplit/);
        const options = JSON.parse(
            split.textContent?.replace(/^\S+ /, "") ?? "{}"
        );

        expect(options.referrer).toBeTruthy();
        expect(options.referee).toBeTruthy();
        expect(options.commission).toBeTruthy();
        expect(options.rewards).toBeUndefined();
        expect(options.referrer).not.toBe(options.referee);
    });

    it("ends the plan caption at the last period's end, named by the progression", () => {
        render(
            <SubscriptionRewardRows
                reward={subscriptionPlan({
                    stepBy: "amount",
                    stepAmount: 30,
                    periods: [
                        fixedPeriod(3, values(10, 5, 2)),
                        fixedPeriod(12, values(5, 3, 1)),
                    ],
                })}
                currencyGlyph="€"
            />
        );

        expect(
            screen.getByText(`${KEY}.planEnd.amount {"step":12}`)
        ).toBeInTheDocument();
    });

    it("says when each period's rewards unlock under its title", () => {
        render(
            <SubscriptionRewardRows
                reward={subscriptionPlan({
                    periods: [
                        fixedPeriod(3, values(10, 5, 2)),
                        fixedPeriod(12, values(5, 3, 1)),
                    ],
                })}
                currencyGlyph="€"
            />
        );

        expect(
            screen.getByText(`${WHEN}.first → ${WHEN}.renewal {"count":2}`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                `${WHEN}.renewal {"count":3} → ${WHEN}.renewal {"count":11}`
            )
        ).toBeInTheDocument();
    });

    it("says unpaid rewards go back to the budget when they expire", () => {
        render(
            <SubscriptionRewardRows
                reward={subscriptionPlan({
                    inactivityDays: 60,
                    periods: [fixedPeriod(3, values(10, 5, 2))],
                })}
                currencyGlyph="€"
            />
        );

        expect(
            screen.getByText(`${KEY}.inactivityValue {"count":60}`)
        ).toBeInTheDocument();
        expect(screen.getByText(`${KEY}.inactivityHint`)).toBeInTheDocument();
    });
});
