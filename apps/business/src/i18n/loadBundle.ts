import i18next from "i18next";
import type { SupportedLang } from "./config";

const bundles = {
    en: () => import("./locales/en"),
    fr: () => import("./locales/fr"),
} satisfies Record<SupportedLang, unknown>;

/** Loads and registers a language's bundle; idempotent. Components re-render through `bindI18nStore: "added"`. */
export async function loadBundle(lang: SupportedLang): Promise<void> {
    if (i18next.hasResourceBundle(lang, "translation")) return;
    const { translation } = await bundles[lang]();
    i18next.addResourceBundle(lang, "translation", translation);
}

/** Switches the UI language, loading its bundle first so the UI never shows missing keys. */
export async function switchLanguage(lang: SupportedLang): Promise<void> {
    await loadBundle(lang);
    await i18next.changeLanguage(lang);
}
