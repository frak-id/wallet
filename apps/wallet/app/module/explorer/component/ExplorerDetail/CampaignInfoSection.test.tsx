import type { MerchantReward } from "@frak-labs/core-sdk";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { buildCampaignView } from "../../campaignView";
import { buildRewardOffer } from "../../rewardOffer";
import { CampaignInfoSection } from "./CampaignInfoSection";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key}:${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    }),
}));

const now = new Date("2026-01-01T00:00:00.000Z");

function fixed(amount: number) {
    return {
        payoutType: "fixed" as const,
        amount: {
            amount,
            eurAmount: amount,
            usdAmount: amount,
            gbpAmount: amount,
        },
    };
}

const base: MerchantReward = {
    campaignId: "c1",
    name: "Campaign",
    interactionTypeKey: "purchase",
    conditions: [],
    referrer: fixed(10),
    referee: fixed(4),
    defaultLockupSeconds: 3 * 86_400,
};

const plan: MerchantReward = {
    ...base,
    subscription: {
        stepBy: "cycle",
        steps: [
            { from: 1, to: 1, referrer: fixed(10), referee: fixed(4) },
            {
                from: 2,
                to: 24,
                referrer: {
                    payoutType: "percentage",
                    percent: 20,
                    percentOf: "purchase_amount",
                },
            },
        ],
    },
};

const cappedPlan: MerchantReward = {
    ...base,
    subscription: {
        stepBy: "cycle",
        steps: [
            { from: 1, to: 1, referrer: fixed(10), referee: fixed(4) },
            { from: 2, to: 24, referrer: fixed(5), referee: fixed(2) },
        ],
    },
};

const percentPlan: MerchantReward = {
    ...base,
    subscription: {
        stepBy: "cycle",
        steps: [
            {
                from: 1,
                to: 12,
                referrer: {
                    payoutType: "percentage",
                    percent: 20,
                    percentOf: "purchase_amount",
                },
            },
        ],
    },
};

function renderSection(reward: MerchantReward) {
    const view = buildCampaignView([reward], "en", now);
    return render(
        <CampaignInfoSection
            view={view}
            offer={buildRewardOffer(view, undefined, "m1")}
            merchantName="Brand"
        />
    );
}

describe("CampaignInfoSection", () => {
    test("lists each payment range of a plan with its own reward", () => {
        const { getAllByText, getByText } = renderSection(plan);

        expect(getAllByText('reward.plan.step.label:{"step":1}')).toHaveLength(
            2
        );
        expect(
            getByText('explorer.detail.plan.paymentRange:{"from":2,"to":24}')
        ).toBeInTheDocument();
        expect(
            getByText('explorer.rewardTable.percent:{"percent":20}')
        ).toBeInTheDocument();
    });

    test("words the plan's availability and instructions around the plan", () => {
        const { getByText, queryByText } = renderSection(plan);

        expect(
            getByText(
                'explorer.detail.plan.availabilityPendingDays:{"count":3}'
            )
        ).toBeInTheDocument();
        expect(
            getByText(/^explorer\.detail\.step2TitlePlan:/)
        ).toBeInTheDocument();
        expect(queryByText("explorer.rewardTable.everyPurchase")).toBeNull();
    });

    test("words a plan with an uncapped share as a floor, from 10 €", () => {
        const { getByText } = renderSection(plan);

        expect(
            getByText(
                /^explorer\.detail\.step2TitlePlan:.*explorer\.detail\.fromInline.*10/
            )
        ).toBeInTheDocument();
    });

    test("words a capped plan as a ceiling, up to the plan total", () => {
        const { getByText } = renderSection(cappedPlan);

        expect(
            getByText(
                /^explorer\.detail\.step2TitlePlan:.*explorer\.detail\.upToInline.*125/
            )
        ).toBeInTheDocument();
    });

    test("words a percentage-only plan as a share of each payment", () => {
        const { getByText } = renderSection(percentPlan);

        expect(
            getByText(
                /^explorer\.detail\.step2TitlePlanPercent:.*explorer\.detail\.upToInline.*20/
            )
        ).toBeInTheDocument();
    });

    test("keeps the basket table of a one-shot campaign", () => {
        const { getAllByText, getByText, queryByText } = renderSection(base);

        expect(getAllByText("explorer.rewardTable.everyPurchase")).toHaveLength(
            2
        );
        expect(
            getByText('explorer.detail.pendingDays:{"count":3}')
        ).toBeInTheDocument();
        expect(queryByText(/step2TitlePlan/)).toBeNull();
    });
});
