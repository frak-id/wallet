import { describe, expect, it } from "vitest";
import { sumAmountsBy } from "./numeric";

describe("sumAmountsBy", () => {
    it("sums decimal amounts per key and skips rows without one", () => {
        const rows = [
            { key: "a", amount: "1.5" },
            { key: null, amount: "9" },
            { key: "b", amount: "2" },
            { key: "a", amount: "0.25" },
        ];
        expect(sumAmountsBy(rows, (row) => row.key)).toEqual(
            new Map([
                ["a", 1.75],
                ["b", 2],
            ])
        );
    });
});
