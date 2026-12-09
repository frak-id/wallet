import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    diffPromotion,
    initialDraft,
    initialScope,
    type PromotionDraft,
    type PromotionScope,
    toPromotionFields,
    validatePromotion,
} from "./promotionForm";

const draft: PromotionDraft = {
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: "2",
    startsAt: "2026-12-10T00:00",
    endsAt: "2026-12-24T00:00",
    budget: "1000",
};
const scope: PromotionScope = {
    recipients: ["referrer", "referee"],
    allBrands: true,
    merchantIds: [],
};
const creating = { creating: true, spent: 0 };

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T12:00:00"));
});
afterEach(() => vi.useRealTimers());

describe("validatePromotion", () => {
    it("accepts the example promotion", () => {
        expect(validatePromotion(draft, scope, creating)).toEqual([]);
    });

    it.each(["ab", "lower", "-DASH", "A".repeat(33)])(
        "rejects the code %s",
        (code) => {
            expect(
                validatePromotion({ ...draft, code }, scope, creating)
            ).toEqual(["code"]);
        }
    );

    it("does not check the code of an existing promotion", () => {
        expect(
            validatePromotion({ ...draft, code: "" }, scope, {
                creating: false,
                spent: 0,
            })
        ).toEqual([]);
    });

    it.each(["1", "1.009", "10.5", "", "abc"])(
        "rejects the multiplier %s",
        (value) => {
            expect(
                validatePromotion(
                    { ...draft, multiplier: value },
                    scope,
                    creating
                )
            ).toEqual(["multiplier"]);
        }
    );

    it.each(["1.01", "10"])("accepts the multiplier %s", (value) => {
        expect(
            validatePromotion({ ...draft, multiplier: value }, scope, creating)
        ).toEqual([]);
    });

    it("refuses a new promotion that has already ended, but not an edit", () => {
        const past = {
            ...draft,
            startsAt: "2026-12-01T00:00",
            endsAt: "2026-12-05T00:00",
        };
        expect(validatePromotion(past, scope, creating)).toEqual(["ended"]);
        expect(
            validatePromotion(past, scope, { creating: false, spent: 0 })
        ).toEqual([]);
    });

    it("needs a recipient, and a brand unless every brand is boosted", () => {
        expect(
            validatePromotion(
                draft,
                { recipients: [], allBrands: false, merchantIds: [] },
                creating
            )
        ).toEqual(["recipients", "brands"]);
    });

    it("needs an end after the start", () => {
        expect(
            validatePromotion(
                { ...draft, endsAt: draft.startsAt },
                scope,
                creating
            )
        ).toEqual(["window"]);
    });

    it("keeps the budget at or above what was spent", () => {
        const editing = { creating: false, spent: 250 };
        expect(
            validatePromotion({ ...draft, budget: "249" }, scope, editing)
        ).toEqual(["budgetBelowSpent"]);
        expect(
            validatePromotion({ ...draft, budget: "250" }, scope, editing)
        ).toEqual([]);
        expect(
            validatePromotion({ ...draft, budget: "0" }, scope, editing)
        ).toEqual(["budget"]);
    });

    it("caps the budget at a billion", () => {
        expect(
            validatePromotion(
                { ...draft, budget: "1000000000" },
                scope,
                creating
            )
        ).toEqual([]);
        expect(
            validatePromotion({ ...draft, budget: "1e15" }, scope, creating)
        ).toEqual(["budget"]);
    });
});

describe("toPromotionFields", () => {
    it("sends null brands for every explorer brand", () => {
        expect(toPromotionFields(draft, scope).merchantIds).toBeNull();
    });

    it("sends the picked brands otherwise", () => {
        expect(
            toPromotionFields(draft, {
                ...scope,
                allBrands: false,
                merchantIds: ["m1"],
            }).merchantIds
        ).toEqual(["m1"]);
    });
});

describe("diffPromotion", () => {
    const initial = { draft, scope };

    it("sends nothing when nothing changed", () => {
        expect(diffPromotion(initial, { ...draft }, { ...scope })).toEqual({});
    });

    it("sends only the changed fields", () => {
        const changes = diffPromotion(
            initial,
            {
                ...draft,
                name: " Xmas ",
                budget: "1500.0",
                endsAt: "2026-12-26T00:00",
            },
            scope
        );
        expect(changes).toEqual({
            name: "Xmas",
            budget: 1500,
            endsAt: new Date("2026-12-26T00:00"),
        });
    });

    it("ignores a trimmed name and a reformatted number", () => {
        expect(
            diffPromotion(
                initial,
                { ...draft, name: " Christmas ", multiplier: "2.0" },
                scope
            )
        ).toEqual({});
    });

    it("compares recipients as a set", () => {
        expect(
            diffPromotion(initial, draft, {
                ...scope,
                recipients: ["referee", "referrer"],
            })
        ).toEqual({});
        expect(
            diffPromotion(initial, draft, { ...scope, recipients: ["referee"] })
        ).toEqual({ recipients: ["referee"] });
    });

    it("sends the brands when the scope switches either way", () => {
        const selected = {
            ...scope,
            allBrands: false,
            merchantIds: ["m1", "m2"],
        };
        expect(diffPromotion(initial, draft, selected)).toEqual({
            merchantIds: ["m1", "m2"],
        });
        expect(diffPromotion({ draft, scope: selected }, draft, scope)).toEqual(
            { merchantIds: null }
        );
    });

    it("compares picked brands as a set", () => {
        const selected = {
            ...scope,
            allBrands: false,
            merchantIds: ["m1", "m2"],
        };
        expect(
            diffPromotion({ draft, scope: selected }, draft, {
                ...selected,
                merchantIds: ["m2", "m1"],
            })
        ).toEqual({});
        expect(
            diffPromotion({ draft, scope: selected }, draft, {
                ...selected,
                merchantIds: ["m1"],
            })
        ).toEqual({ merchantIds: ["m1"] });
    });
});

describe("initial state", () => {
    it("boosts every reward on every brand by default", () => {
        expect(initialScope()).toEqual({
            recipients: ["referrer", "referee", "welcome_bonus"],
            allBrands: true,
            merchantIds: [],
        });
        expect(initialDraft().multiplier).toBe("2");
    });
});
