import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RewardCard } from "./RewardCard";
import type { SharingReward } from "./types";

// Echoes the i18next context into the key, so assertions read the variant picked.
const t = (key: string, options?: { context?: string }): string =>
    options?.context ? `[${key}_${options.context}]` : `[${key}]`;
const merchant = { name: "Test Merchant" };
const upToLabel = "[sdk.sharingPage.card.upTo]";
const fromLabel = "[sdk.sharingPage.card.from]";
const planReward = (extra: {
    upTo?: boolean;
    from?: boolean;
    payoutType?: "tiered";
}): SharingReward => ({
    status: "ready",
    ...extra,
    breakdown: { plan: { steps: [] } },
});
const tagline1 = "[sdk.sharingPage.card.tagline1]";
const tagline2 = "[sdk.sharingPage.card.tagline2]";

describe("RewardCard", () => {
    it.each<[string, SharingReward]>([
        ["a tiered reward", { status: "ready", payoutType: "tiered" }],
        ["a subscription plan", planReward({ upTo: true })],
    ])("marks %s as a ceiling", (_, reward) => {
        render(<RewardCard merchant={merchant} reward={reward} t={t} />);

        expect(screen.getByText(upToLabel)).toBeInTheDocument();
    });

    it("shows a fixed reward as is", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={{ status: "ready", payoutType: "fixed" }}
                t={t}
            />
        );

        expect(screen.queryByText(upToLabel)).not.toBeInTheDocument();
        expect(document.body).toHaveTextContent(tagline2);
    });

    it("spreads a plan's tagline over the subscription instead of every purchase", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={planReward({ upTo: true })}
                t={t}
            />
        );

        expect(document.body).toHaveTextContent(tagline1);
        expect(document.body).toHaveTextContent(
            "[sdk.sharingPage.card.tagline2_plan]"
        );
        expect(document.body).not.toHaveTextContent(tagline2);
    });

    it("words a plan floor as from, with the plan tagline", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={planReward({ from: true })}
                t={t}
            />
        );

        expect(screen.getByText(fromLabel)).toBeInTheDocument();
        expect(screen.queryByText(upToLabel)).not.toBeInTheDocument();
        expect(document.body).toHaveTextContent(
            "[sdk.sharingPage.card.tagline2_plan]"
        );
    });

    it("words a tiered plan lead by its plan, not by the tiered tagline", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={planReward({ upTo: true, payoutType: "tiered" })}
                t={t}
            />
        );

        expect(document.body).toHaveTextContent(tagline1);
        expect(document.body).not.toHaveTextContent(
            "[sdk.sharingPage.card.tagline1_tiered]"
        );
        expect(document.body).toHaveTextContent(
            "[sdk.sharingPage.card.tagline2_plan]"
        );
    });

    it("holds the taglines back while a seeded headline may still change", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={{ status: "ready", provisional: true }}
                t={t}
            />
        );

        expect(document.body).not.toHaveTextContent(tagline1);
        expect(document.body).not.toHaveTextContent(tagline2);
        expect(document.body).toHaveTextContent(
            "[sdk.sharingPage.card.amount]"
        );
    });
});
