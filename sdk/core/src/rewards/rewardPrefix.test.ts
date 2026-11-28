import { describe, expect, it } from "vitest";
import { rewardPrefixBefore } from "./rewardPrefix";

describe("rewardPrefixBefore", () => {
    it.each([
        ["Earn up to ", "upTo", "up to"],
        ["Earn UP  TO ", "upTo", "UP  TO"],
        ["Gagnez jusqu'à ", "upTo", "jusqu'à"],
        ["Gagnez jusqu’à ", "upTo", "jusqu’à"],
        ["Gagnez jusqu'a ", "upTo", "jusqu'a"],
        ["Earn from ", "from", "from"],
        ["Gagnez à partir de ", "from", "à partir de"],
        ["Gagnez À PARTIR DE ", "from", "À PARTIR DE"],
        ["Earn **up to** ", "upTo", "up to"],
        ["Earn _from_ ", "from", "from"],
        ["up to", "upTo", "up to"],
    ])("reads %j as %s", (before, kind, words) => {
        const match = rewardPrefixBefore(before);

        expect(match?.kind).toBe(kind);
        expect(before.slice(match?.start, match?.end)).toBe(words);
    });

    it.each([
        ["Earn "],
        [""],
        ["Earn backup to "],
        ["Earn mailfrom "],
        ["Earn up to 5 and "],
        ["Gagnez bonjusqu'à "],
        ["Earn up to it "],
    ])("finds nothing in %j", (before) => {
        expect(rewardPrefixBefore(before)).toBeUndefined();
    });
});
