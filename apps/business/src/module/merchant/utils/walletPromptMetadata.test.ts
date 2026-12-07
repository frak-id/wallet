import i18next from "i18next";
import { beforeEach, describe, expect, it } from "vitest";
import { fallbackLng, supportedLngs } from "@/i18n/config";
import en from "@/i18n/locales/en/translation.json";
import fr from "@/i18n/locales/fr/translation.json";
import { walletPromptMetadata } from "./walletPromptMetadata";

describe("walletPromptMetadata", () => {
    beforeEach(async () => {
        await i18next.init({
            lng: "en",
            fallbackLng,
            supportedLngs,
            partialBundledLanguages: true,
            resources: {},
        });
    });

    it("describes in both languages for a visitor who loaded only one", async () => {
        const metadata = await walletPromptMetadata({
            titleKey: "funding.walletPrompt.withdraw.title",
            descriptionKey: "funding.walletPrompt.withdraw.description",
        });

        expect(metadata.header.title).toBe(
            en.funding.walletPrompt.withdraw.title
        );
        expect(metadata.i18n.fr["sdk.modal.sendTransaction.description"]).toBe(
            fr.funding.walletPrompt.withdraw.description
        );
        expect(metadata.i18n.en["sdk.modal.sendTransaction.description"]).toBe(
            en.funding.walletPrompt.withdraw.description
        );
    });
});
