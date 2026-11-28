import { describe, expect, it } from "vitest";
import { splitRewardPrefix } from "@/i18n/rewardWording";
import { fillRewardPlaceholder } from "./placeholder";

describe("fillRewardPlaceholder", () => {
    it.each([
        ["Earn {REWARD}!", "up to 30 €", "Earn up to 30 €!"],
        ["Earn up to {REWARD}!", "up to 30 €", "Earn up to 30 €!"],
        ["Earn UP  TO {REWARD}!", "up to 30 €", "Earn UP  TO 30 €!"],
        ["Gagnez jusqu'à {REWARD}", "jusqu’à 30 €", "Gagnez jusqu'à 30 €"],
        ["Gagnez jusqu’à {REWARD}", "jusqu’à 30 €", "Gagnez jusqu’à 30 €"],
        ["Up to {REWARD}, or {REWARD}", "up to 9 €", "Up to 9 €, or up to 9 €"],
        ["Earn up to {REWARD}!", "30 €", "Earn up to 30 €!"],
        ["Earn **up to** {REWARD}!", "up to 30 €", "Earn **up to** 30 €!"],
        ["Earn {REWARD}!", "from 10 €", "Earn from 10 €!"],
        ["Earn from {REWARD}!", "from 10 €", "Earn from 10 €!"],
        ["Gagnez {REWARD} !", "à partir de 10 €", "Gagnez à partir de 10 € !"],
        [
            "Gagnez à partir de {REWARD}",
            "à partir de 10 €",
            "Gagnez à partir de 10 €",
        ],
    ])("fills %s with %s", (template, reward, expected) => {
        expect(fillRewardPlaceholder(template, reward)).toBe(expected);
    });

    it.each([
        ["Earn up to {REWARD}!", "from 10 €", "Earn from 10 €!"],
        ["Earn UP TO {REWARD}!", "from 10 €", "Earn from 10 €!"],
        ["Earn **up to** {REWARD}!", "from 10 €", "Earn **from** 10 €!"],
        [
            "Gagnez jusqu’à {REWARD}",
            "à partir de 10 €",
            "Gagnez à partir de 10 €",
        ],
        [
            "Gagnez jusqu'à {REWARD}",
            "à partir de 10 €",
            "Gagnez à partir de 10 €",
        ],
        ["Earn from {REWARD}!", "up to 30 €", "Earn up to 30 €!"],
        [
            "Up to {REWARD}, or up to {REWARD}",
            "from 5 €",
            "from 5 €, or from 5 €",
        ],
    ])(
        "swaps the template's prefix in %s for the floor or ceiling %s",
        (template, reward, expected) => {
            expect(fillRewardPlaceholder(template, reward)).toBe(expected);
        }
    );

    it("does not read a word merely ending in the prefix as one", () => {
        expect(fillRewardPlaceholder("Mailfrom {REWARD}", "up to 9 €")).toBe(
            "Mailfrom up to 9 €"
        );
    });

    it("strips the placeholder when there is no reward", () => {
        expect(fillRewardPlaceholder("Earn up to {REWARD}!", undefined)).toBe(
            "Earn up to !"
        );
    });
});

describe("splitRewardPrefix", () => {
    it.each([
        ["up to 30 €", { kind: "upTo", prefix: "up to", figure: "30 €" }],
        ["jusqu’à 30 €", { kind: "upTo", prefix: "jusqu’à", figure: "30 €" }],
        ["from 10 €", { kind: "from", prefix: "from", figure: "10 €" }],
        [
            "à partir de 10 €",
            { kind: "from", prefix: "à partir de", figure: "10 €" },
        ],
        ["30 €", { prefix: "", figure: "30 €" }],
    ])("splits %s", (reward, expected) => {
        expect(splitRewardPrefix(reward)).toEqual(expected);
    });
});
