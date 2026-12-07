import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { afterEach, describe, expect, it } from "vitest";
import { detection, fallbackLng, resolveLang, supportedLngs } from "./config";
import { localePreloadScript } from "./preloadScript";

type Scenario = {
    query?: string;
    cookie?: string;
    session?: string;
    local?: string;
    languages: string[];
};

const chunks = { en: "assets/en.js", fr: "assets/fr.js" };

function arrange({ query, cookie, session, local, languages }: Scenario) {
    window.history.replaceState(null, "", `/login${query ? `?${query}` : ""}`);
    if (cookie) document.cookie = `i18next=${cookie}; path=/`;
    if (session) sessionStorage.setItem("i18nextLng", session);
    if (local) localStorage.setItem("i18nextLng", local);
    Object.defineProperty(navigator, "languages", {
        value: languages,
        configurable: true,
    });
    Object.defineProperty(navigator, "language", {
        value: languages[0],
        configurable: true,
    });
}

function preloadedLang() {
    new Function(localePreloadScript(chunks))();
    const href = document.head
        .querySelector<HTMLLinkElement>("link[rel=modulepreload]:last-of-type")
        ?.getAttribute("href");
    return href === `/${chunks.en}`
        ? "en"
        : href === `/${chunks.fr}`
          ? "fr"
          : href;
}

async function detectedLang() {
    const instance = i18next.createInstance().use(LanguageDetector);
    await instance.init({
        supportedLngs,
        fallbackLng,
        resources: {},
        detection: { ...detection, caches: [] },
    });
    return resolveLang(instance.language);
}

afterEach(() => {
    document.cookie = "i18next=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    sessionStorage.clear();
    localStorage.clear();
    for (const link of document.head.querySelectorAll(
        "link[rel=modulepreload]"
    ))
        link.remove();
});

describe("localePreloadScript", () => {
    it.each<[string, Scenario]>([
        ["a French browser", { languages: ["fr-FR"] }],
        ["an English browser", { languages: ["en-US"] }],
        [
            "an exact code ranked after a regional one",
            { languages: ["en-US", "fr"] },
        ],
        [
            "an unsupported first browser language",
            { languages: ["de-DE", "en-GB"] },
        ],
        ["no supported language", { languages: ["es-ES"] }],
        [
            "the query string over the browser",
            { query: "lng=en", languages: ["fr"] },
        ],
        [
            "the last of repeated query values",
            { query: "lng=fr&lng=en", languages: ["fr-FR"] },
        ],
        [
            "an unsupported query value",
            { query: "lng=de", languages: ["en-US"] },
        ],
        [
            "the query string over the cookie",
            { query: "lng=en", cookie: "fr", languages: ["fr"] },
        ],
        [
            "the cookie over session storage",
            { cookie: "en", session: "fr", languages: ["fr"] },
        ],
        [
            "session storage over local storage",
            { session: "en", local: "fr", languages: ["fr"] },
        ],
        ["local storage over the browser", { local: "en", languages: ["fr"] }],
        ["an uppercase stored code", { local: "EN", languages: ["fr-FR"] }],
        [
            "an uppercase regional code",
            { local: "EN-us", languages: ["fr-FR"] },
        ],
        ["an underscore code", { local: "en_US", languages: ["fr-FR"] }],
    ])("preloads what the detector picks for %s", async (_name, scenario) => {
        arrange(scenario);
        expect(preloadedLang()).toBe(await detectedLang());
    });
});
