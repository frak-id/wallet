/**
 * Page loads of the wallet's production build, served the way nginx serves it, in headless
 * Chromium on a desktop and on a throttled phone, with the light suite's backend and RPC mocks.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
    CLIENT_ID,
    MERCHANT_ID,
    mockDefaultApiRoutes,
    REFERRER_REWARD_EUR,
} from "../../../apps/wallet/tests-light/mocks/api.ts";
import { RETURN_SCHEME } from "../../../apps/wallet/tests-light/mocks/nativeHost.ts";
import {
    sessionStoreValue,
    unauthenticatedSessionStoreValue,
} from "../../../apps/wallet/tests-light/mocks/sessions.ts";
import {
    isStandaloneEntry,
    standaloneFile,
} from "../../../apps/wallet/tests-light/standaloneRoutes.ts";
import { build, CONDITIONS, root, throttle } from "./lib.ts";
import { measureLoad, OBSERVE_PAGE, serveDist, spaFile } from "./pageLoad.ts";

build("sdk", "wallet");

const { chromium, devices } = createRequire(
    join(root, "apps/wallet/package.json")
)("@playwright/test") as typeof import("@playwright/test");

const dist = pathToFileURL(join(root, "apps/wallet/dist/"));
// nginx.conf: the standalone documents by exact match, assets by file, the SPA for the rest.
const server = serveDist((pathname) =>
    isStandaloneEntry(pathname)
        ? standaloneFile(dist, pathname)
        : spaFile(dist, pathname)
);
const { origin } = server;

// The phone is the Pixel 7 the light suite targets.
const VIEWPORTS = {
    desktop: { viewport: { width: 1280, height: 800 } },
    mobile: devices["Pixel 7"],
} as const;

const native = {
    embed: "native",
    returnScheme: RETURN_SCHEME,
    sid: "s1",
    lng: "en",
};
// Each page's `ready` is the first frame a user can act on: its own content, not a skeleton.
const PAGES = {
    sharing: {
        path: `/sharing?${new URLSearchParams({ merchantId: MERCHANT_ID, link: "https://acme.example.com", clientId: CLIENT_ID, sdkVersion: "1.0.0-beta.1", ...native })}`,
        session: unauthenticatedSessionStoreValue,
        ready: `document.querySelector('[role="dialog"]') && new RegExp("Earn\\\\b.*${REFERRER_REWARD_EUR}").test(document.body.innerText)`,
    },
    install: {
        path: `/install?${new URLSearchParams({ m: MERCHANT_ID, a: CLIENT_ID, ...native })}`,
        session: unauthenticatedSessionStoreValue,
        // The code renders one box per letter, so innerText spaces it out.
        ready: `document.body.textContent.includes("LOLA10")`,
    },
    // Logged out, /wallet redirects to /register, so this also times the redirect.
    "spa-register": {
        path: "/wallet",
        session: unauthenticatedSessionStoreValue,
        ready: `[...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Get started")`,
    },
    "spa-wallet": {
        path: "/wallet",
        session: sessionStoreValue,
        ready: `[...document.querySelectorAll("h1")].some((h) => h.textContent?.trim() === "Wallet") && document.querySelector("main")?.textContent?.includes("Total balance")`,
    },
} as const;

try {
    for (const condition of ["desktop", "mobile"] as const) {
        const browser = await chromium.launch({
            headless: true,
            args: ["--enable-precise-memory-info"],
        });
        try {
            for (const [name, page] of Object.entries(PAGES)) {
                const context = await browser.newContext({
                    ...VIEWPORTS[condition],
                    locale: "en-US",
                    serviceWorkers: "block",
                });
                // Registered first, so the mocks win: nothing else leaves the origin.
                await context.route(
                    (url) => url.origin !== origin,
                    (route) => route.abort("blockedbyclient")
                );
                await context.addInitScript(
                    (session) =>
                        localStorage.setItem(
                            "frak_session_store",
                            JSON.stringify(session)
                        ),
                    page.session
                );
                await context.addInitScript(OBSERVE_PAGE);
                const tab = await context.newPage();
                await mockDefaultApiRoutes(tab, origin);
                await tab.route(
                    "**/*/user/identity/install-code/generate",
                    (route) =>
                        route.fulfill({
                            json: {
                                code: "LOLA10",
                                expiresAt: new Date(
                                    Date.now() + 3_600_000
                                ).toISOString(),
                            },
                        })
                );
                await throttle(
                    await context.newCDPSession(tab),
                    CONDITIONS[condition]
                );

                await measureLoad(
                    tab,
                    `${origin}${page.path}`,
                    page.ready,
                    condition,
                    name
                );
                await context.unrouteAll({ behavior: "ignoreErrors" });
                await context.close();
            }
        } finally {
            await browser.close();
        }
    }
} finally {
    await server.stop();
}
