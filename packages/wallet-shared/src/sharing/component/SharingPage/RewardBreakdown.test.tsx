import type { EstimatedReward } from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RewardBreakdown } from "./RewardBreakdown";

// Deterministic stand-in for the merchant-aware `t`: echoes the interpolated
// values so assertions read against concrete text instead of raw keys.
const t = (key: string, opts?: Record<string, unknown>): string => {
    switch (key) {
        case "sdk.sharingPage.faq.reward.referrerLabel":
            return "Reward as ambassador";
        case "sdk.sharingPage.faq.reward.refereeLabel":
            return "Reward for referee";
        case "sdk.sharingPage.faq.reward.percentOfBasket":
            return `${opts?.percent}% of basket`;
        case "sdk.sharingPage.faq.reward.percentOfEligible":
            return `${opts?.percent}% of eligible products`;
        case "sdk.sharingPage.faq.reward.percentExample":
            return `e.g. ${opts?.reward} for ${opts?.basket}`;
        case "sdk.sharingPage.faq.reward.tierAndAbove":
            return `${opts?.min} and above`;
        case "sdk.sharingPage.faq.reward.plan.first":
            return "First payment";
        case "sdk.sharingPage.faq.reward.plan.payment":
            return `Payment ${opts?.from}`;
        case "sdk.sharingPage.faq.reward.plan.payments":
            return `Payments ${opts?.from} to ${opts?.to}`;
        case "sdk.sharingPage.faq.reward.plan.reward":
            return `Reward ${opts?.from}`;
        case "sdk.sharingPage.faq.reward.plan.rewards":
            return `Rewards ${opts?.from} to ${opts?.to}`;
        case "sdk.sharingPage.faq.reward.plan.percentOfPayment":
            return `${opts?.percent}% of the payment`;
        case "sdk.sharingPage.card.upToAmount":
            return `up to ${opts?.reward}`;
        default:
            return key;
    }
};

// `formatAmount` uses no-break spaces; Testing Library normalizes DOM
// whitespace to plain spaces, so align expected strings the same way.
const fmt = (eur: number) => formatAmount(eur).replace(/\s/g, " ");

const tokenAmount = (eur: number) => ({
    amount: eur,
    eurAmount: eur,
    usdAmount: eur,
    gbpAmount: eur,
});

const fixed = (eur: number): EstimatedReward => ({
    payoutType: "fixed",
    amount: tokenAmount(eur),
});

const percentage = (percent: number): EstimatedReward => ({
    payoutType: "percentage",
    percent,
    percentOf: "purchase_amount",
});

const tiered = (
    tiers: Extract<EstimatedReward, { payoutType: "tiered" }>["tiers"]
): EstimatedReward => ({
    payoutType: "tiered",
    tierField: "purchase_amount",
    tiers,
});

describe("RewardBreakdown", () => {
    it("renders tiered rows for both audiences", () => {
        const referrer = tiered([
            { minValue: 0, maxValue: 50, amount: tokenAmount(8) },
            { minValue: 50, amount: tokenAmount(18) },
        ]);
        const referee = tiered([
            { minValue: 0, maxValue: 50, amount: tokenAmount(2) },
            { minValue: 50, amount: tokenAmount(5) },
        ]);

        render(<RewardBreakdown referrer={referrer} referee={referee} t={t} />);

        expect(screen.getByText("Reward as ambassador")).toBeInTheDocument();
        expect(screen.getByText("Reward for referee")).toBeInTheDocument();

        // Per-audience amounts (unique) render as formatted values.
        expect(screen.getByText(fmt(8))).toBeInTheDocument();
        expect(screen.getByText(fmt(18))).toBeInTheDocument();
        expect(screen.getByText(fmt(2))).toBeInTheDocument();
        expect(screen.getByText(fmt(5))).toBeInTheDocument();

        // Bounded range + open-ended top tier appear once per audience.
        expect(screen.getAllByText(`0\u2013${fmt(50)}`)).toHaveLength(2);
        expect(screen.getAllByText(`${fmt(50)} and above`)).toHaveLength(2);
    });

    it("prices tier amounts and bounds in the merchant currency", () => {
        const referrer = tiered([
            { minValue: 0, maxValue: 50, amount: tokenAmount(8) },
            { minValue: 50, amount: tokenAmount(18) },
        ]);

        render(<RewardBreakdown referrer={referrer} currency="usd" t={t} />);

        expect(
            screen.getByText(formatAmount(8, "usd").replace(/\s/g, " "))
        ).toBeInTheDocument();
        expect(screen.queryByText(fmt(8))).not.toBeInTheDocument();
        expect(
            screen.getByText(
                `${formatAmount(50, "usd").replace(/\s/g, " ")} and above`
            )
        ).toBeInTheDocument();
    });

    it("groups the lower bound of a range like the upper one", () => {
        const referrer = tiered([
            { minValue: 1000, maxValue: 5000, amount: tokenAmount(50) },
            { minValue: 12.5, maxValue: 20, amount: tokenAmount(1) },
            { minValue: 12.999, maxValue: 30, amount: tokenAmount(2) },
        ]);

        render(<RewardBreakdown referrer={referrer} t={t} />);

        const exact = { normalizer: (text: string) => text };
        expect(
            screen.getByText("1\u00a0000–5\u00a0000\u00a0€", exact)
        ).toBeInTheDocument();
        expect(screen.getByText("12,50–20\u00a0€", exact)).toBeInTheDocument();
        expect(screen.getByText("13–30\u00a0€", exact)).toBeInTheDocument();
    });

    it("renders a percentage reward with a worked example at the 100 reference basket", () => {
        render(<RewardBreakdown referrer={percentage(10)} t={t} />);

        expect(screen.getByText("10% of basket")).toBeInTheDocument();
        expect(
            screen.getByText(`e.g. ${fmt(10)} for ${fmt(100)}`)
        ).toBeInTheDocument();
    });

    it("bumps the example basket to the campaign minimum when higher", () => {
        render(
            <RewardBreakdown
                referrer={percentage(10)}
                minPurchaseValue={150}
                t={t}
            />
        );

        expect(
            screen.getByText(`e.g. ${fmt(15)} for ${fmt(150)}`)
        ).toBeInTheDocument();
    });

    it("renders percent tiers with a per-tier example", () => {
        render(
            <RewardBreakdown
                referrer={tiered([{ minValue: 0, maxValue: 100, percent: 5 }])}
                t={t}
            />
        );

        expect(screen.getByText("5% of basket")).toBeInTheDocument();
        expect(
            screen.getByText(`e.g. ${fmt(5)} for ${fmt(100)}`)
        ).toBeInTheDocument();
    });

    it("shows only the audience that has a percentage/tiered reward", () => {
        render(
            <RewardBreakdown
                referrer={percentage(12)}
                referee={fixed(3)}
                t={t}
            />
        );

        expect(screen.getByText("Reward as ambassador")).toBeInTheDocument();
        expect(
            screen.queryByText("Reward for referee")
        ).not.toBeInTheDocument();
    });

    it("renders nothing when both rewards are fixed", () => {
        const { container } = render(
            <RewardBreakdown referrer={fixed(5)} referee={fixed(2)} t={t} />
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("renders nothing for a tiered reward with no tiers", () => {
        const { container } = render(
            <RewardBreakdown referrer={tiered([])} t={t} />
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("renders nothing when no rewards are provided", () => {
        const { container } = render(<RewardBreakdown t={t} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("renders 'eligible products' copy and no worked example for a matched-items-basis percentage", () => {
        render(
            <RewardBreakdown
                referrer={{
                    payoutType: "percentage",
                    percent: 10,
                    percentOf: "matched_items_amount",
                }}
                t={t}
            />
        );

        expect(
            screen.getByText("10% of eligible products")
        ).toBeInTheDocument();
        expect(screen.queryByText(/e\.g\./)).not.toBeInTheDocument();
    });

    it("renders 'eligible products' copy and no worked example for matched-items-basis percent tiers", () => {
        render(
            <RewardBreakdown
                referrer={{
                    payoutType: "tiered",
                    tierField: "purchase.matchedAmount",
                    tiers: [{ minValue: 0, maxValue: 100, percent: 5 }],
                }}
                t={t}
            />
        );

        expect(screen.getByText("5% of eligible products")).toBeInTheDocument();
        expect(screen.queryByText(/e\.g\./)).not.toBeInTheDocument();
    });

    it("still renders the basket copy and worked example when not scoped", () => {
        render(<RewardBreakdown referrer={percentage(10)} t={t} />);

        expect(screen.getByText("10% of basket")).toBeInTheDocument();
        expect(
            screen.getByText(`e.g. ${fmt(10)} for ${fmt(100)}`)
        ).toBeInTheDocument();
    });

    it("renders basket copy WITH the worked example for a product-gated campaign whose reward is still a whole-basket percentage", () => {
        // A campaign can carry a `productScope` while its reward is still
        // `percentOf: "purchase_amount"`: the copy follows the reward's basis.
        render(
            <RewardBreakdown
                referrer={{
                    payoutType: "percentage",
                    percent: 10,
                    percentOf: "purchase_amount",
                }}
                t={t}
            />
        );

        expect(screen.getByText("10% of basket")).toBeInTheDocument();
        expect(
            screen.getByText(`e.g. ${fmt(10)} for ${fmt(100)}`)
        ).toBeInTheDocument();
    });
});

describe("RewardBreakdown subscription plan", () => {
    const cyclePlan = {
        stepBy: "cycle" as const,
        steps: [
            { from: 1, to: 1, referrer: fixed(10), referee: fixed(4) },
            { from: 2, to: 5, referrer: fixed(5) },
        ],
    };

    it("lists each side's step ranges with their amounts", () => {
        render(<RewardBreakdown plan={cyclePlan} t={t} />);

        expect(screen.getByText("Reward as ambassador")).toBeInTheDocument();
        expect(screen.getByText("Reward for referee")).toBeInTheDocument();
        expect(screen.getAllByText("First payment")).toHaveLength(2);
        expect(screen.getByText("Payments 2 to 5")).toBeInTheDocument();
        expect(screen.getByText(fmt(10))).toBeInTheDocument();
        expect(screen.getByText(fmt(5))).toBeInTheDocument();
        expect(screen.getByText(fmt(4))).toBeInTheDocument();
    });

    it("prices the money steps in the merchant currency", () => {
        render(<RewardBreakdown plan={cyclePlan} currency="usd" t={t} />);

        expect(
            screen.getByText(formatAmount(10, "usd").replace(/\s/g, " "))
        ).toBeInTheDocument();
        expect(screen.queryByText(fmt(10))).not.toBeInTheDocument();
    });

    it("explains how the steps unlock for the plan's stepBy", () => {
        render(<RewardBreakdown plan={cyclePlan} t={t} />);

        expect(
            screen.getAllByText("sdk.sharingPage.faq.reward.plan.by_cycle")
        ).toHaveLength(2);
    });

    it("counts rewards rather than payments on an amount plan", () => {
        render(
            <RewardBreakdown
                plan={{
                    stepBy: "amount",
                    steps: [
                        { from: 1, to: 1, referrer: fixed(10) },
                        { from: 2, to: 2, referrer: fixed(5) },
                        { from: 3, to: 4, referrer: fixed(2) },
                    ],
                }}
                t={t}
            />
        );

        expect(screen.getByText("Reward 2")).toBeInTheDocument();
        expect(screen.getByText("Rewards 3 to 4")).toBeInTheDocument();
        expect(
            screen.getByText("sdk.sharingPage.faq.reward.plan.by_amount")
        ).toBeInTheDocument();
    });

    it("words a percentage step as a share of the payment, never of the basket", () => {
        render(
            <RewardBreakdown
                referrer={percentage(20)}
                plan={{
                    steps: [
                        { from: 1, to: 1, referrer: percentage(20) },
                        { from: 2, to: 4, referrer: percentage(10) },
                    ],
                }}
                t={t}
            />
        );

        expect(screen.getByText("20% of the payment")).toBeInTheDocument();
        expect(screen.getByText("10% of the payment")).toBeInTheDocument();
        expect(screen.queryByText(/of basket/)).not.toBeInTheDocument();
        expect(screen.queryByText(/e\.g\./)).not.toBeInTheDocument();
    });

    it("words a tiered step as a ceiling", () => {
        render(
            <RewardBreakdown
                plan={{
                    steps: [
                        {
                            from: 1,
                            to: 1,
                            referrer: tiered([
                                {
                                    minValue: 0,
                                    maxValue: 50,
                                    amount: tokenAmount(8),
                                },
                                { minValue: 50, amount: tokenAmount(18) },
                            ]),
                        },
                    ],
                }}
                t={t}
            />
        );

        expect(screen.getByText(`up to ${fmt(18)}`)).toBeInTheDocument();
    });

    it("skips a side the plan never pays", () => {
        render(
            <RewardBreakdown
                plan={{
                    steps: [{ from: 1, to: 2, referrer: fixed(5) }],
                }}
                t={t}
            />
        );

        expect(screen.getByText("Reward as ambassador")).toBeInTheDocument();
        expect(
            screen.queryByText("Reward for referee")
        ).not.toBeInTheDocument();
    });

    it("renders nothing for a plan with no paid steps", () => {
        const { container } = render(
            <RewardBreakdown
                referrer={percentage(10)}
                plan={{ steps: [{ from: 1, to: 1 }] }}
                t={t}
            />
        );
        expect(container).toBeEmptyDOMElement();
    });
});
