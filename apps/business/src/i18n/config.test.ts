import { describe, expect, it } from "vitest";
import {
    defaultNS,
    fallbackLng,
    interpolation,
    resolveLang,
    supportedLngs,
} from "./config";

describe("resolveLang", () => {
    it.each([
        ["en", "en"],
        ["en-US", "en"],
        ["fr", "fr"],
        ["de", "fr"],
        [undefined, "fr"],
    ])("%s → %s", (language, expected) => {
        expect(resolveLang(language)).toBe(expected);
    });
});

describe("i18n config", () => {
    describe("supportedLngs", () => {
        it("should contain en and fr", () => {
            expect(supportedLngs).toContain("en");
            expect(supportedLngs).toContain("fr");
        });

        it("should have exactly 2 languages", () => {
            expect(supportedLngs).toHaveLength(2);
        });

        it("should have en and fr in order", () => {
            expect(supportedLngs[0]).toBe("en");
            expect(supportedLngs[1]).toBe("fr");
        });
    });

    describe("fallbackLng", () => {
        it("should be fr", () => {
            expect(fallbackLng).toBe("fr");
        });

        it("should be in supported languages", () => {
            expect(supportedLngs).toContain(fallbackLng);
        });
    });

    describe("defaultNS", () => {
        it("should be translation", () => {
            expect(defaultNS).toBe("translation");
        });
    });

    describe("interpolation", () => {
        it("should have escapeValue set to false", () => {
            expect(interpolation.escapeValue).toBe(false);
        });
    });
});
