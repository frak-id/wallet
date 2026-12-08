/**
 * Page loads of the merchant dashboard's production build in headless Chromium on a desktop,
 * logged in through demo mode, with every request that leaves the origin blocked.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build, CONDITIONS, root, throttle } from "./lib.ts";
import { measureLoad, OBSERVE_PAGE, serveDist, spaFile } from "./pageLoad.ts";

build("sdk", "business");

const { chromium } = createRequire(join(root, "apps/wallet/package.json"))(
    "@playwright/test"
) as typeof import("@playwright/test");

const dist = pathToFileURL(join(root, "apps/business/dist/"));
const server = serveDist((pathname) => spaFile(dist, pathname));
const { origin } = server;

// The demo merchant `/demo` lands on; its stores and campaigns come from src/mock/*.json.
const MERCHANT = "11111111-1111-1111-1111-111111111111";
const hasText = (text: string) =>
    `document.querySelector("main")?.textContent?.includes(${JSON.stringify(text)})`;
const heading = (text: string) =>
    `[...document.querySelectorAll("h1")].some((h) => h.textContent?.trim() === ${JSON.stringify(text)})`;
// Each page's `ready` is its own content from the demo data, not a skeleton.
const PAGES = {
    login: {
        path: "/login",
        demo: false,
        ready: `[...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Continue with Frak")`,
    },
    dashboard: {
        path: `/m/${MERCHANT}/dashboard`,
        demo: true,
        ready: `${heading("My stores")} && ${hasText("shop.example.com")}`,
    },
    campaigns: {
        path: `/m/${MERCHANT}/campaigns/list`,
        demo: true,
        ready: `${heading("All campaigns")} && ${hasText("Summer Referral Campaign")}`,
    },
} as const;

// What `/demo` seeds, written before load so the measured visit is the first one.
const seed = (demo: boolean) => {
    if (window.top !== window) return;
    localStorage.setItem(
        "business_welcomePopup_v1",
        JSON.stringify({ state: { hasSeenWelcome: true }, version: 0 })
    );
    if (!demo) return;
    localStorage.setItem(
        "business-auth",
        JSON.stringify({
            state: {
                token: "demo-token",
                wallet: "0x0000000000000000000000000000000000000001",
                accountId: null,
                authMethod: "siwe",
                expiresAt: Date.now() + 86_400_000,
                pending2fa: false,
            },
            version: 1,
        })
    );
};

try {
    const browser = await chromium.launch({
        headless: true,
        args: ["--enable-precise-memory-info"],
    });
    try {
        for (const [name, page] of Object.entries(PAGES)) {
            const context = await browser.newContext({
                viewport: { width: 1280, height: 900 },
                locale: "en-US",
            });
            await context.route(
                (url) => url.origin !== origin,
                (route) => route.abort("blockedbyclient")
            );
            await context.addInitScript(seed, page.demo);
            await context.addInitScript(OBSERVE_PAGE);
            const tab = await context.newPage();
            await throttle(
                await context.newCDPSession(tab),
                CONDITIONS.desktop
            );
            await measureLoad(
                tab,
                `${origin}${page.path}`,
                page.ready,
                "desktop",
                name
            );
            await context.unrouteAll({ behavior: "ignoreErrors" });
            await context.close();
        }
    } finally {
        await browser.close();
    }
} finally {
    await server.stop();
}
