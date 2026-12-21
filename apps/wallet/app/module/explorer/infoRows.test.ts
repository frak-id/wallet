import { enTranslate } from "@/tests/helpers/enTranslate";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import type { CampaignView } from "./campaignView";
import { infoRows } from "./infoRows";

const base: CampaignView = {
    status: "live",
    isPlan: false,
    headlineUpTo: false,
    headlineFrom: false,
    headlinePercent: false,
    refereePlanUpTo: false,
    refereePlanFrom: false,
    refereePlanPercent: false,
    isImmediate: true,
    hasProductScope: false,
};

const labels = (view: CampaignView) =>
    infoRows(view, enTranslate).map(({ label }) => label);

describe("infoRows", () => {
    test("always states when the earnings become available", () => {
        expect(infoRows(base, enTranslate)).toEqual([
            {
                kind: "availability",
                label: "Earnings availability",
                value: "Immediate",
            },
        ]);
    });

    test("spells out a pending period in days", () => {
        const rows = infoRows(
            { ...base, isImmediate: false, pendingDays: 7 },
            enTranslate
        );
        expect(rows[0]).toMatchObject({
            label: "Earnings availability",
            value: "7 days",
        });
    });

    test("shows the end date first, only when the campaign has one left", () => {
        const ending = {
            ...base,
            daysRemaining: 23,
            formattedEndDate: "31/12/2026",
        };
        expect(infoRows(ending, enTranslate)[0]).toEqual({
            kind: "endDate",
            label: "Ends in 23 days",
            value: "31/12/2026",
        });
        expect(labels({ ...ending, daysRemaining: null })).toEqual([
            "Earnings availability",
        ]);
    });

    test("puts the minimum purchase and the product scope after the availability", () => {
        expect(
            labels({
                ...base,
                minPurchaseDisplay: "€30",
                hasProductScope: true,
            })
        ).toEqual([
            "Earnings availability",
            "Minimum purchase amount",
            "On selected products only",
        ]);
    });
});
