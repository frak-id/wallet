import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RewardDefinition } from "@/types/Campaign";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    }),
}));

import {
    SubscriptionRewardsSection,
    SubscriptionTriggerSection,
} from "./SubscriptionRewards";

const fixed = (
    recipient: "referrer" | "referee",
    amount: number,
    cycles?: { from: number; to: number }
): RewardDefinition => ({
    recipient,
    type: "token",
    amountType: "fixed",
    amount,
    ...(cycles ? { cycles } : {}),
});

const CONFIG = "campaigns.details.config.subscription";
const PROGRESSION = "campaigns.create.validation.subscription.progression";
const TITLE = "campaigns.create.reward.subscription.periods.title";
const WHEN = "campaigns.create.reward.subscription.periods.when";

describe("SubscriptionRewardsSection (ConfigTab)", () => {
    const rewards = [
        fixed("referrer", 10, { from: 1, to: 1 }),
        fixed("referrer", 5, { from: 2, to: 5 }),
        fixed("referee", 4, { from: 1, to: 1 }),
    ];

    it("names each range like the wizard's periods instead of one flat reward", () => {
        render(
            <SubscriptionRewardsSection
                rewards={rewards}
                subscription={{ inactivityDays: 45 }}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${TITLE}.cycle.one {"from":1}`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(`${TITLE}.cycle.range {"from":2,"to":5}`)
        ).toBeInTheDocument();
    });

    it("calls a range covering the whole plan all of its steps", () => {
        render(
            <SubscriptionRewardsSection
                rewards={[fixed("referrer", 5, { from: 1, to: 6 })]}
                subscription={{ stepBy: "duration", stepDays: 30 }}
                currency="€"
            />
        );

        expect(screen.getByText(`${TITLE}.duration.all`)).toBeInTheDocument();
    });

    it("ends each recipient's plan at its own last step", () => {
        render(
            <SubscriptionRewardsSection
                rewards={[
                    fixed("referrer", 5, { from: 1, to: 5 }),
                    fixed("referee", 2, { from: 1, to: 2 }),
                    fixed("referee", 1, { from: 3, to: 3 }),
                ]}
                subscription={{}}
                currency="€"
            />
        );

        expect(screen.getByText(`${TITLE}.cycle.all`)).toBeInTheDocument();
        expect(
            screen.getByText(`${TITLE}.cycle.range {"from":1,"to":2}`)
        ).toBeInTheDocument();
    });

    it("says when each range's steps unlock, like the wizard's period cards", () => {
        render(
            <SubscriptionRewardsSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(screen.getAllByText(`${WHEN}.first`)).toHaveLength(2);
        expect(
            screen.getByText(
                `${WHEN}.renewal {"count":1} → ${WHEN}.renewal {"count":4}`
            )
        ).toBeInTheDocument();
    });

    it("lists the ranges in step order whatever the stored order", () => {
        render(
            <SubscriptionRewardsSection
                rewards={[rewards[1], rewards[0]]}
                subscription={{}}
                currency="€"
            />
        );

        const labels = screen
            .getAllByText(/periods\.title\.cycle\.(one|range)/)
            .map((node) => node.textContent);
        expect(labels).toEqual([
            `${TITLE}.cycle.one {"from":1}`,
            `${TITLE}.cycle.range {"from":2,"to":5}`,
        ]);
    });

    it("prices each range with its own reward value", () => {
        const { container } = render(
            <SubscriptionRewardsSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(container.textContent).toContain(
            'campaigns.details.config.rewards.fixed {"amount":10,"currency":"€"}'
        );
        expect(container.textContent).toContain(
            'campaigns.details.config.rewards.fixed {"amount":5,"currency":"€"}'
        );
    });

    it("renders a range outside the first-payment and renewal shape instead of failing", () => {
        render(
            <SubscriptionRewardsSection
                rewards={[
                    fixed("referrer", 3, { from: 4, to: 9 }),
                    fixed("referrer", 1, { from: 7, to: 7 }),
                ]}
                subscription={{}}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${TITLE}.cycle.range {"from":4,"to":9}`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(`${TITLE}.cycle.one {"from":7}`)
        ).toBeInTheDocument();
    });

    it("names an amount plan's ranges as rewards, with the amount paid that unlocks them", () => {
        render(
            <SubscriptionRewardsSection
                rewards={rewards}
                subscription={{ stepBy: "amount", stepAmount: 30 }}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${TITLE}.amount.range {"from":2,"to":5}`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                `${WHEN}.paid {"amount":"30\u00a0€"} → ${WHEN}.paid {"amount":"120\u00a0€"}`,
                {
                    normalizer: (text) => text,
                }
            )
        ).toBeInTheDocument();
    });

    it("words a percentage after step 1 of an amount plan as a share of the amount paid", () => {
        const percent = (from: number, to: number): RewardDefinition => ({
            recipient: "referrer",
            type: "token",
            amountType: "percentage",
            percent: 10,
            percentOf: "purchase_amount",
            cycles: { from, to },
        });
        render(
            <SubscriptionRewardsSection
                rewards={[percent(1, 1), percent(2, 5)]}
                subscription={{ stepBy: "amount", stepAmount: 30 }}
                currency="€"
            />
        );

        expect(
            screen.getByText(
                'campaigns.details.config.rewards.percentageOfStep {"percent":10,"amount":"30\u00a0€"}',
                { normalizer: (text) => text }
            )
        ).toBeInTheDocument();
    });

    it("shows the plan totals and Frak's commission like the wizard", () => {
        render(
            <SubscriptionRewardsSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(
            screen.getByText(
                "campaigns.create.reward.subscription.totals.title"
            )
        ).toBeInTheDocument();
    });

    it("renders the empty notice when the campaign has no reward yet", () => {
        render(
            <SubscriptionRewardsSection
                rewards={[]}
                subscription={{}}
                currency="€"
            />
        );

        const section = screen.getByRole("heading", {
            name: `${CONFIG}.title`,
        }).parentElement as HTMLElement;
        expect(
            within(section).getByText("campaigns.details.config.rewards.empty")
        ).toBeInTheDocument();
    });
});

describe("SubscriptionTriggerSection (ConfigTab)", () => {
    const rewards = [
        fixed("referrer", 10, { from: 1, to: 1 }),
        fixed("referrer", 5, { from: 2, to: 5 }),
        fixed("referee", 4, { from: 1, to: 1 }),
    ];

    it("says a plan starts on a subscription's first payment, not on any order", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(screen.getByText(`${CONFIG}.trigger`)).toBeInTheDocument();
        expect(
            screen.getByText(`${CONFIG}.firstRewardValue`)
        ).toBeInTheDocument();
        expect(screen.getByText(`${PROGRESSION}.cycle`)).toBeInTheDocument();
    });

    it("ends the plan at the last step any recipient is paid", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${CONFIG}.planEndValue.cycle {"step":5}`)
        ).toBeInTheDocument();
    });

    it("counts rewards on an amount plan in rewards, unlocked by the amount paid", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{ stepBy: "amount", stepAmount: 30 }}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${PROGRESSION}.amount {"amount":"30\u00a0€"}`, {
                normalizer: (text) => text,
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(`${CONFIG}.planEndValue.amount {"step":5}`)
        ).toBeInTheDocument();
    });

    it("shows the length of a duration plan's steps", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{ stepBy: "duration", stepDays: 30 }}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${PROGRESSION}.duration {"count":30}`)
        ).toBeInTheDocument();
    });

    it("shows which payments count, in the campaign's currency", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(
            screen.getByText(
                `${CONFIG}.countedPaymentsValue {"amount":"0\u00a0€"}`,
                { normalizer: (text) => text }
            )
        ).toBeInTheDocument();
    });

    it("shows the inactivity window the rule stores", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{ inactivityDays: 45 }}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${CONFIG}.inactivityValue {"count":45}`)
        ).toBeInTheDocument();
    });

    it("shows the 90-day default when the rule stores no inactivity window", () => {
        render(
            <SubscriptionTriggerSection
                rewards={rewards}
                subscription={{}}
                currency="€"
            />
        );

        expect(
            screen.getByText(`${CONFIG}.inactivityValue {"count":90}`)
        ).toBeInTheDocument();
    });

    it("leaves the plan end out while no reward has a range", () => {
        render(
            <SubscriptionTriggerSection
                rewards={[]}
                subscription={{}}
                currency="€"
            />
        );

        expect(screen.queryByText(`${CONFIG}.planEnd`)).toBeNull();
    });
});
