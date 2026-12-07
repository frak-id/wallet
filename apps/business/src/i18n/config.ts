// This is the list of languages the business app supports.
export const supportedLngs = ["en", "fr"] as const;

export type SupportedLang = (typeof supportedLngs)[number];

export const fallbackLng = "fr" satisfies SupportedLang;

/** The language the UI shows for i18next's `language`: English only when asked for, French otherwise. */
export function resolveLang(language: string | undefined): SupportedLang {
    return language?.startsWith("en") ? "en" : fallbackLng;
}

// The default namespace for the business app.
export const defaultNS = "translation";

/** The detectors `localePreloadScript` can replay; adding one here makes it fail to typecheck until it can. */
export type Detector =
    | "querystring"
    | "cookie"
    | "sessionStorage"
    | "localStorage"
    | "navigator";

/** The detector's lookups, spelled out: `localePreloadScript` reads the same keys in the same order. */
export const detection = {
    order: [
        "querystring",
        "cookie",
        "sessionStorage",
        "localStorage",
        "navigator",
    ] satisfies Detector[],
    lookupQuerystring: "lng",
    lookupCookie: "i18next",
    lookupSessionStorage: "i18nextLng",
    lookupLocalStorage: "i18nextLng",
};

export const interpolation = {
    escapeValue: false, // ensures HTML entities are not escaped
};
