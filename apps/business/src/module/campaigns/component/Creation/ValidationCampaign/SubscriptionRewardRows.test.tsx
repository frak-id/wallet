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
});
