/**
 * Page loads of the wallet's production build, served the way nginx serves it, in headless
 * Chromium on a desktop and on a throttled phone, with the light suite's backend and RPC mocks.
 */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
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
import {
    build,
    CONDITIONS,
    root,
    sumLongTasks,
    throttle,
    write,
} from "./lib.ts";

build("sdk", "wallet");

const { chromium, devices } = createRequire(
    join(root, "apps/wallet/package.json")
)("@playwright/test") as typeof import("@playwright/test");

const dist = pathToFileURL(join(root, "apps/wallet/dist/"));
const MIME: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".ico": "image/x-icon",
};
// nginx.conf: the standalone documents by exact match, assets by file, the SPA for the rest.
function fileFor(pathname: string): URL | null {
    const url = standaloneFile(dist, pathname);
    if (!url || isStandaloneEntry(pathname)) return url;
    if (extname(pathname)) return existsSync(url) ? url : null;
    return new URL("index.html", dist);
}
const gzipped = new Map<string, Blob>();
const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req) {
        const file = fileFor(new URL(req.url).pathname);
        if (!file) return new Response("not found", { status: 404 });
        const type = MIME[extname(file.pathname)] ?? "application/octet-stream";
        let body = gzipped.get(file.href);
        if (!body) {
            body = new Blob([gzipSync(readFileSync(file))]);
            gzipped.set(file.href, body);
        }
        return new Response(body, {
            headers: { "content-type": type, "content-encoding": "gzip" },
        });
    },
});
const origin = `http://127.0.0.1:${server.port}`;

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

// Paint, shift and long-task entries, buffered from navigation start, as Lighthouse reads them.
const OBSERVE = `(() => {
    const m = (window.__uphill = { lcp: 0, cls: 0, blocking: 0 });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    ${sumLongTasks("m.blocking")}
})();`;

type Measured = { lcp: number; cls: number; blocking: number };
declare global {
    interface Window {
        __uphill: Measured;
    }
    interface Performance {
        memory: { usedJSHeapSize: number };
    }
}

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
                await context.addInitScript(OBSERVE);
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

                // A page carrying `returnScheme` never fires `load`, so wait on content only.
                await tab.goto(`${origin}${page.path}`, {
                    waitUntil: "commit",
                });
                const ready = await tab.evaluate(async (predicate) => {
                    const check = new Function(`return Boolean(${predicate})`);
                    const deadline = performance.now() + 30_000;
                    while (!check()) {
                        if (performance.now() > deadline)
                            throw new Error(`not ready: ${predicate}`);
                        await new Promise((r) => requestAnimationFrame(r));
                    }
                    return performance.now();
                }, page.ready);
                // Long tasks right after the first usable frame still block the first tap.
                await tab.waitForTimeout(500);
                const result = await tab.evaluate((readyAt) => {
                    const entries = [
                        ...performance.getEntriesByType("navigation"),
                        ...performance.getEntriesByType("resource"),
                    ].filter(
                        (e) => e.startTime <= readyAt
                    ) as PerformanceResourceTiming[];
                    return {
                        ...window.__uphill,
                        requests: entries.length,
                        bytes: entries.reduce(
                            (sum, e) => sum + e.encodedBodySize,
                            0
                        ),
                        heap: performance.memory.usedJSHeapSize,
                    };
                }, ready);

                write(`${condition}: ready-time ${name} ${ready.toFixed(1)}ms`);
                write(
                    `${condition}: largest-paint ${name} ${result.lcp.toFixed(1)}ms`
                );
                write(
                    `${condition}: blocking-time ${name} ${result.blocking.toFixed(1)}ms`
                );
                write(
                    `${condition}: layout-shift ${name} ${result.cls.toFixed(4)}`
                );
                write(`${condition}: requests ${name} ${result.requests}`);
                write(`${condition}: page-bytes ${name} ${result.bytes}B`);
                write(`${condition}: js-heap ${name} ${result.heap}B`);
                await context.unrouteAll({ behavior: "ignoreErrors" });
                await context.close();
            }
        } finally {
            await browser.close();
        }
    }
} finally {
    await server.stop(true);
}
