import { describe, expect, it } from "vitest";
import { resolveRewardKind } from "./rewardKind";

describe("resolveRewardKind", () => {
    it("lets the placement win over the attribute", () => {
        expect(resolveRewardKind("purchase", "subscription")).toBe("purchase");
    });

    it("uses the attribute when the placement sets none", () => {
        expect(resolveRewardKind(undefined, "subscription")).toBe(
            "subscription"
        );
    });

    it("ignores values that are not a reward kind", () => {
        expect(resolveRewardKind("everything", "")).toBeUndefined();
        expect(resolveRewardKind("everything", "purchase")).toBe("purchase");
    });
});
