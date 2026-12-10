import type { EstimatedReward } from "@frak-labs/core-sdk";
import { describe, expect, it } from "vitest";
import { buildRewardTable } from "./rewardTable";

function amount(eur: number) {
    return { amount: eur, eurAmount: eur, usdAmount: eur, gbpAmount: eur };
}

function fixed(eur: number): EstimatedReward {
    return { payoutType: "fixed", amount: amount(eur) };
}

function percentage(percent: number): EstimatedReward {
    return { payoutType: "percentage", percent, percentOf: "purchase_amount" };
}

function tiered(
    tiers: [min: number, max: number | undefined, eur: number][]
): EstimatedReward {
    return {
        payoutType: "tiered",
        tierField: "purchase.amount",
        tiers: tiers.map(([minValue, maxValue, eur]) => ({
            minValue,
            maxValue,
            amount: amount(eur),
        })),
    };
}

const eur = (value: number) => ({ kind: "amount", eur: value });

const harmoReferrer = tiered([
    [0, 50, 8],
    [50, undefined, 18],
]);
const harmoReferee = tiered([
    [0, 50, 2],
    [50, undefined, 5],
]);

describe("buildRewardTable", () => {
    it("gives a row per bracket with both cells for the Harmo shape", () => {
        expect(
            buildRewardTable([harmoReferrer, harmoReferee], undefined)
        ).toEqual([
            {
                range: { kind: "below", max: 50 },
                cells: [eur(8), eur(2)],
            },
            {
                range: { kind: "from", min: 50 },
                cells: [eur(18), eur(5)],
            },
        ]);
    });

    it("keeps every quantity tier when the campaign has a minimum basket", () => {
        const byQuantity: EstimatedReward = {
            payoutType: "tiered",
            tierField: "purchase.matchedQuantity",
            tiers: [
                { minValue: 1, maxValue: 3, amount: amount(2) },
                { minValue: 3, amount: amount(5) },
            ],
        };
        expect(buildRewardTable([byQuantity], 30)).toEqual([
            { range: { kind: "between", min: 1, max: 3 }, cells: [eur(2)] },
            { range: { kind: "from", min: 3 }, cells: [eur(5)] },
        ]);
    });

    it("gives one every-purchase row for two fixed rewards", () => {
        expect(buildRewardTable([fixed(5), fixed(4)], undefined)).toEqual([
            { range: { kind: "every" }, cells: [eur(5), eur(4)] },
        ]);
    });

    it("gives one every-purchase row of percent cells for two percentages", () => {
        expect(
            buildRewardTable([percentage(10), percentage(5)], undefined)
        ).toEqual([
            {
                range: { kind: "every" },
                cells: [
                    { kind: "percent", percent: 10, matchedItems: false },
                    { kind: "percent", percent: 5, matchedItems: false },
                ],
            },
        ]);
    });

    it("flags a percentage of the matched items", () => {
        const [row] = buildRewardTable(
            [
                {
                    payoutType: "percentage",
                    percent: 10,
                    percentOf: "matched_items_amount",
                },
            ],
            undefined
        );

        expect(row.cells).toEqual([
            { kind: "percent", percent: 10, matchedItems: true },
        ]);
    });

    it("starts at the minimum purchase and keeps the bracket that contains it", () => {
        expect(buildRewardTable([harmoReferrer, harmoReferee], 30)).toEqual([
            {
                range: { kind: "between", min: 30, max: 50 },
                cells: [eur(8), eur(2)],
            },
            {
                range: { kind: "from", min: 50 },
                cells: [eur(18), eur(5)],
            },
        ]);
    });

    it("merges different brackets into the union of their boundaries", () => {
        const referrer = tiered([
            [0, 40, 8],
            [40, undefined, 18],
        ]);

        expect(buildRewardTable([referrer, harmoReferee], undefined)).toEqual([
            {
                range: { kind: "below", max: 40 },
                cells: [eur(8), eur(2)],
            },
            {
                range: { kind: "between", min: 40, max: 50 },
                cells: [eur(18), eur(2)],
            },
            {
                range: { kind: "from", min: 50 },
                cells: [eur(18), eur(5)],
            },
        ]);
    });

    it("repeats a fixed reward on every row beside a tiered one", () => {
        expect(buildRewardTable([harmoReferrer, fixed(3)], undefined)).toEqual([
            {
                range: { kind: "below", max: 50 },
                cells: [eur(8), eur(3)],
            },
            {
                range: { kind: "from", min: 50 },
                cells: [eur(18), eur(3)],
            },
        ]);
    });

    it("shows no row below the first tier", () => {
        const startsAt20 = tiered([
            [20, 50, 8],
            [50, undefined, 18],
        ]);

        expect(buildRewardTable([startsAt20], undefined)).toEqual([
            {
                range: { kind: "between", min: 20, max: 50 },
                cells: [eur(8)],
            },
            {
                range: { kind: "from", min: 50 },
                cells: [eur(18)],
            },
        ]);
    });

    it("leaves a cell empty where a reward has no tier", () => {
        const startsAt20 = tiered([[20, undefined, 5]]);

        expect(
            buildRewardTable([harmoReferrer, startsAt20], undefined)
        ).toEqual([
            {
                range: { kind: "below", max: 20 },
                cells: [eur(8), undefined],
            },
            {
                range: { kind: "between", min: 20, max: 50 },
                cells: [eur(8), eur(5)],
            },
            {
                range: { kind: "from", min: 50 },
                cells: [eur(18), eur(5)],
            },
        ]);
    });
});
