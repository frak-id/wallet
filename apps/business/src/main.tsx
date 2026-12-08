import { RouterProvider } from "@tanstack/react-router";
import i18next from "i18next";
import I18nextBrowserLanguageDetector from "i18next-browser-languagedetector";
import { StrictMode, startTransition } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider, initReactI18next } from "react-i18next";
import {
    captureBusinessPageview,
    initBusinessAnalytics,
} from "@/module/common/utils/analytics";
import {
    defaultNS,
    detection,
    fallbackLng,
    interpolation,
    resolveLang,
    supportedLngs,
} from "./i18n/config";
import { loadBundle } from "./i18n/loadBundle";
import { getRouter } from "./router";

initBusinessAnalytics();

const router = getRouter();
router.subscribe("onResolved", ({ pathChanged }) => {
    if (pathChanged) captureBusinessPageview();
});

declare module "@tanstack/react-router" {
    interface Register {
        router: ReturnType<typeof getRouter>;
    }
}

async function main() {
    await i18next
        .use(initReactI18next)
        .use(I18nextBrowserLanguageDetector)
        .init({
            defaultNS,
            ns: ["translation"],
            fallbackLng,
            supportedLngs,
            partialBundledLanguages: true,
            resources: {},
            debug: import.meta.env.DEV,
            interpolation,
            detection,
            react: {
                // Re-render when a lazy bundle is added: `languageChanged`
                // fires before the bundle has loaded.
                bindI18nStore: "added",
            },
        });

    // First render waits for the bundle, so no raw keys show. index.html
    // preloads it alongside the boot JS (`localePreloadScript`).
    await loadBundle(resolveLang(i18next.language));

    // For language changes that skip `switchLanguage`.
    i18next.on("languageChanged", (lng) => {
        void loadBundle(resolveLang(lng));
    });

    const rootElement = document.getElementById("root");
    if (!rootElement) {
        throw new Error("Root element not found");
    }

    startTransition(() => {
        const root = createRoot(rootElement);
        root.render(
            <I18nextProvider i18n={i18next}>
                <StrictMode>
                    <RouterProvider router={router} />
                </StrictMode>
            </I18nextProvider>
        );
    });
}

main().catch((error) => console.error(error));
