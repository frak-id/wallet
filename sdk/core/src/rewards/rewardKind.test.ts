import { describe, expect, it } from "vitest";
import { parseRewardKind } from "./rewardKind";

describe("parseRewardKind", () => {
    it("keeps the two known kinds", () => {
        expect(parseRewardKind("subscription")).toBe("subscription");
        expect(parseRewardKind("purchase")).toBe("purchase");
    });

    it("drops anything else", () => {
        expect(parseRewardKind("")).toBeUndefined();
        expect(parseRewardKind("Subscription")).toBeUndefined();
        expect(parseRewardKind(null)).toBeUndefined();
        expect(parseRewardKind(undefined)).toBeUndefined();
        expect(parseRewardKind(1)).toBeUndefined();
    });
});
