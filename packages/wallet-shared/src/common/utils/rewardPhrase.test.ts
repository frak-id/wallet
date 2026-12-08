import { describe, expect, it } from "vitest";
import {
    type RewardPrefix,
    swapRewardPrefix,
    wordEstimatedReward,
    wordRewardPlaceholders,
} from "./rewardPhrase";

describe("wordRewardPlaceholders", () => {
    it("routes a bare placeholder to the phrase variable", () => {
        expect(wordRewardPlaceholders("Earn {{ estimatedReward }}!")).toBe(
            "Earn {{ estimatedRewardPhrase }}!"
        );
    });

    it.each([
        "Earn up to {{ estimatedReward }}!",
        "Earn UP  TO {{estimatedReward}}!",
        "Gagnez jusqu'à {{ estimatedReward }} !",
        "Gagnez jusqu’à **{{ estimatedReward }}** !",
        "Gagnez jusqu'a {{ estimatedReward }} !",
        "Earn from {{ estimatedReward }}!",
        "Gagnez à partir de **{{ estimatedReward }}** !",
    ])("leaves %s as is", (text) => {
        expect(wordRewardPlaceholders(text)).toBe(text);
    });

    it("words each placeholder on its own", () => {
        expect(
            wordRewardPlaceholders(
                "up to {{ estimatedReward }} or {{ estimatedReward }}"
            )
        ).toBe("up to {{ estimatedReward }} or {{ estimatedRewardPhrase }}");
    });

    it("keeps a text without a placeholder", () => {
        expect(wordRewardPlaceholders("Share now")).toBe("Share now");
    });
});

describe("wordRewardPlaceholders word boundary", () => {
    it("words a placeholder after a word merely ending in the prefix", () => {
        expect(wordRewardPlaceholders("Pickup to {{ estimatedReward }}")).toBe(
            "Pickup to {{ estimatedRewardPhrase }}"
        );
    });
});

describe("wordEstimatedReward", () => {
    const t = (
        key:
            | "sdk.sharingPage.card.upToAmount"
            | "sdk.sharingPage.card.upToPercentAmount"
            | "sdk.sharingPage.card.fromAmount",
        { reward }: { reward: string }
    ) => {
        if (key === "sdk.sharingPage.card.upToPercentAmount") {
            return `up to ${reward} of each payment`;
        }
        return key === "sdk.sharingPage.card.upToAmount"
            ? `up to ${reward}`
            : `from ${reward}`;
    };
    const percentParts = {
        integer: "20",
        unit: "%",
        unitPosition: "suffix",
    } as const;

    it("words a ceiling as up to", () => {
        expect(wordEstimatedReward(t, { upTo: true }, "30 €")).toEqual({
            phrase: "up to 30 €",
            prefix: { kind: "upTo", words: "up to" },
        });
    });

    it("words a percent ceiling as a share of each payment", () => {
        expect(
            wordEstimatedReward(t, { upTo: true, parts: percentParts }, "20 %")
        ).toEqual({
            phrase: "up to 20 % of each payment",
            prefix: { kind: "upTo", words: "up to" },
        });
    });

    it("words a floor as from", () => {
        expect(wordEstimatedReward(t, { from: true }, "10 €")).toEqual({
            phrase: "from 10 €",
            prefix: { kind: "from", words: "from" },
        });
    });

    it("leaves any other figure bare", () => {
        expect(wordEstimatedReward(t, {}, "10 €")).toEqual({ phrase: "10 €" });
    });
});

describe("swapRewardPrefix", () => {
    const from: RewardPrefix = { kind: "from", words: "from" };
    const upTo: RewardPrefix = { kind: "upTo", words: "up to" };
    const aPartirDe: RewardPrefix = { kind: "from", words: "à partir de" };

    it("replaces a written up to when the figure is a floor", () => {
        expect(swapRewardPrefix("Earn up to 10 €!", "10 €", from)).toBe(
            "Earn from 10 €!"
        );
    });

    it("replaces a written from when the figure is a ceiling", () => {
        expect(swapRewardPrefix("Earn from 30 €", "30 €", upTo)).toBe(
            "Earn up to 30 €"
        );
    });

    it("keeps markdown around the figure", () => {
        expect(
            swapRewardPrefix("Gagnez jusqu’à **10 €** !", "10 €", aPartirDe)
        ).toBe("Gagnez à partir de **10 €** !");
    });

    it("keeps the capital of a sentence-opening prefix", () => {
        expect(swapRewardPrefix("Up to 10 € for you", "10 €", from)).toBe(
            "From 10 € for you"
        );
    });

    it.each([
        ["a prefix of the same kind", "Earn from 10 €", from],
        ["a bare figure", "Earn 10 €", from],
        ["a figure with no prefix at all", "Earn up to 10 €", undefined],
    ])("leaves %s untouched", (_, text, prefix) => {
        expect(swapRewardPrefix(text, "10 €", prefix)).toBe(text);
    });
});
