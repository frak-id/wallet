import type { EstimatedReward } from "@frak-labs/core-sdk";
import { describe, expect, it } from "vitest";
import { buildRewardTables } from "./rewardTable";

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

function onlyTable(
    rewards: EstimatedReward[],
    minPurchase: number | undefined
) {
    const sections = buildRewardTables(rewards, minPurchase);
    expect(sections).toHaveLength(1);
    return sections[0].rows;
}

const byQuantity: EstimatedReward = {
    payoutType: "tiered",
    tierField: "purchase.matchedQuantity",
    tiers: [
        { minValue: 1, maxValue: 3, amount: amount(2) },
        { minValue: 3, amount: amount(5) },
    ],
};

const harmoReferrer = tiered([
    [0, 50, 8],
    [50, undefined, 18],
]);
const harmoReferee = tiered([
    [0, 50, 2],
    [50, undefined, 5],
]);

describe("buildRewardTables", () => {
    it("gives a row per bracket with both cells for the Harmo shape", () => {
        expect(onlyTable([harmoReferrer, harmoReferee], undefined)).toEqual([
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
        expect(onlyTable([byQuantity], 30)).toEqual([
            { range: { kind: "items", min: 1, last: 2 }, cells: [eur(2)] },
            { range: { kind: "items", min: 3 }, cells: [eur(5)] },
        ]);
    });

    it("gives each tier field its own table, the flat reward joining the first", () => {
        expect(
            buildRewardTables([harmoReferrer, byQuantity, fixed(3)], 30)
        ).toEqual([
            {
                axis: "basket",
                columns: [0, 2],
                rows: [
                    {
                        range: { kind: "between", min: 30, max: 50 },
                        cells: [eur(8), eur(3)],
                    },
                    {
                        range: { kind: "from", min: 50 },
                        cells: [eur(18), eur(3)],
                    },
                ],
            },
            {
                axis: "quantity",
                columns: [1],
                rows: [
                    {
                        range: { kind: "items", min: 1, last: 2 },
                        cells: [eur(2)],
                    },
                    { range: { kind: "items", min: 3 }, cells: [eur(5)] },
                ],
            },
        ]);
    });

    it("includes a quantity tier's max when no tier starts there", () => {
        const upToThree: EstimatedReward = {
            ...byQuantity,
            tiers: [{ minValue: 1, maxValue: 3, amount: amount(2) }],
        };

        expect(onlyTable([upToThree], undefined)).toEqual([
            { range: { kind: "items", min: 1, last: 3 }, cells: [eur(2)] },
        ]);
    });

    it("bounds each quantity reward by its own tiers", () => {
        const byFour: EstimatedReward = {
            ...byQuantity,
            tiers: [
                { minValue: 1, maxValue: 3, amount: amount(2) },
                { minValue: 4, amount: amount(5) },
            ],
        };
        const byFive: EstimatedReward = {
            ...byQuantity,
            tiers: [
                { minValue: 1, maxValue: 5, amount: amount(1) },
                { minValue: 5, amount: amount(3) },
            ],
        };

        expect(onlyTable([byFour, byFive], undefined)).toEqual([
            {
                range: { kind: "items", min: 1, last: 3 },
                cells: [eur(2), eur(1)],
            },
            {
                range: { kind: "items", min: 4, last: 4 },
                cells: [eur(5), eur(1)],
            },
            { range: { kind: "items", min: 5 }, cells: [eur(5), eur(3)] },
        ]);
    });

    it("gives a reward without tiers its own basket table beside quantity tiers", () => {
        expect(buildRewardTables([byQuantity, fixed(3)], undefined)).toEqual([
            {
                axis: "quantity",
                columns: [0],
                rows: [
                    {
                        range: { kind: "items", min: 1, last: 2 },
                        cells: [eur(2)],
                    },
                    { range: { kind: "items", min: 3 }, cells: [eur(5)] },
                ],
            },
            {
                axis: "basket",
                columns: [1],
                rows: [{ range: { kind: "every" }, cells: [eur(3)] }],
            },
        ]);
    });

    it("reads a quantity tier from zero with no max as every purchase", () => {
        const fromZero: EstimatedReward = {
            ...byQuantity,
            tiers: [{ minValue: 0, amount: amount(2) }],
        };

        expect(onlyTable([fromZero], undefined)).toEqual([
            { range: { kind: "every" }, cells: [eur(2)] },
        ]);
    });

    it("gives one every-purchase row for two fixed rewards", () => {
        expect(onlyTable([fixed(5), fixed(4)], undefined)).toEqual([
            { range: { kind: "every" }, cells: [eur(5), eur(4)] },
        ]);
    });

    it("gives one every-purchase row of percent cells for two percentages", () => {
        expect(onlyTable([percentage(10), percentage(5)], undefined)).toEqual([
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
        const [row] = onlyTable(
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
        expect(onlyTable([harmoReferrer, harmoReferee], 30)).toEqual([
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

        expect(onlyTable([referrer, harmoReferee], undefined)).toEqual([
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
        expect(onlyTable([harmoReferrer, fixed(3)], undefined)).toEqual([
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

        expect(onlyTable([startsAt20], undefined)).toEqual([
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

        expect(onlyTable([harmoReferrer, startsAt20], undefined)).toEqual([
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
