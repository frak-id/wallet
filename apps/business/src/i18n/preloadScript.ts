import {
    type Detector,
    detection,
    fallbackLng,
    type SupportedLang,
    supportedLngs,
} from "./config";

/**
 * Runs inline in index.html, so it must not close over anything. Picks the
 * language i18next will (exact code first, then language part) and preloads
 * its chunk. If it throws, the app still boots, just without the preload.
 */
function preloadDetectedLocale(
    options: typeof detection,
    supported: readonly string[],
    fallback: string,
    chunks: Record<string, string>
) {
    const lookups: Record<Detector, () => (string | null | undefined)[]> = {
        querystring: () =>
            new URLSearchParams(location.search)
                .getAll(options.lookupQuerystring)
                .slice(-1),
        cookie: () =>
            document.cookie
                .split(";")
                .map((c) => c.trim())
                .filter((c) => c.startsWith(`${options.lookupCookie}=`))
                .slice(0, 1)
                .map((c) => c.slice(options.lookupCookie.length + 1)),
        sessionStorage: () => [
            sessionStorage.getItem(options.lookupSessionStorage),
        ],
        localStorage: () => [localStorage.getItem(options.lookupLocalStorage)],
        navigator: () => [...(navigator.languages ?? []), navigator.language],
    };
    const candidates = options.order
        .flatMap((detector) => lookups[detector]())
        .filter((c): c is string => !!c);

    // i18next's getBestMatchFromCodes: case is kept, and `_` reads as `-` only for the language part.
    const exact = candidates.find((c) => supported.includes(c));
    const part = candidates
        .map((c) => c.replaceAll("_", "-").split("-")[0])
        .find((c) => supported.includes(c));
    const lang = (exact ?? part ?? fallback).startsWith("en") ? "en" : "fr";

    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = `/${chunks[lang]}`;
    document.head.appendChild(link);
}

/** Inline script that starts the locale chunk's download alongside the boot JS. */
export function localePreloadScript(chunks: Record<SupportedLang, string>) {
    const args = [detection, supportedLngs, fallbackLng, chunks].map((a) =>
        JSON.stringify(a)
    );
    return `(${preloadDetectedLocale.toString()})(${args.join(",")})`;
}
