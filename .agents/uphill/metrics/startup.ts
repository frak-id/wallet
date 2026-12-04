/**
 * What a merchant page pays to start Frak: the SDK and listener iframe booted from a local build in
 * headless Chromium, on a desktop and on a throttled phone, against the verify-listener stubs.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { startServer } from "../../../.pi/skills/verify-listener/scripts/server.ts";
import {
    build,
    CONDITIONS,
    root,
    sumLongTasks,
    throttle,
    write,
} from "./lib.ts";

build("sdk", "listener");

const { chromium } = createRequire(join(root, "apps/wallet/package.json"))(
    "@playwright/test"
) as typeof import("@playwright/test");

// On the phone the iframe shares the page's process, as on Android Chrome, so listener work
// blocks the merchant page.
const ARGS = {
    desktop: [],
    mobile: ["--disable-site-isolation-trials"],
} as const;

const FLOWS = {
    sharing: {
        action: "displaySharingPage",
        args: [{ products: [{ title: "uphill product" }] }],
        selector: '[data-testid="sharing-copy"]',
    },
    modal: {
        action: "displayModal",
        args: [{ steps: { login: { allowSso: false } }, metadata: {} }],
        selector: ".nexus-modal-button-primary",
    },
} as const;

// Long tasks the merchant's own main thread sees.
const OBSERVE_LONG_TASKS = `if (window.top === window) {
    window.__uphillBlocking = 0;
    ${sumLongTasks("window.__uphillBlocking")}
}`;

declare global {
    interface Window {
        __uphillBlocking: number;
        FrakSetup?: {
            client?: {
                waitForConnection: Promise<unknown>;
                waitForSetup: Promise<unknown>;
            };
            core?: Record<string, (...args: unknown[]) => Promise<unknown>>;
        };
    }
    interface Performance {
        memory: { usedJSHeapSize: number };
    }
}

const server = startServer({
    dist: join(root, "apps/listener/dist"),
    sdkDir: join(root, "sdk/components/cdn"),
});

try {
    for (const condition of ["desktop", "mobile"] as const) {
        const browser = await chromium.launch({
            headless: true,
            args: [...ARGS[condition], "--enable-precise-memory-info"],
        });
        try {
            for (const [flow, spec] of Object.entries(FLOWS)) {
                const context = await browser.newContext({
                    viewport: { width: 1280, height: 800 },
                });
                const external = (url: URL) =>
                    url.origin !== server.merchantUrl &&
                    url.origin !== server.walletUrl;
                // The listener's build-time backend and analytics hosts, replayed against the stubs.
                await context.route(external, async (route) => {
                    const u = new URL(route.request().url());
                    const response = await route.fetch({
                        url: `${server.walletUrl}${u.pathname}${u.search}`,
                    });
                    await route.fulfill({ response });
                });
                await context.addInitScript(OBSERVE_LONG_TASKS);
                const page = await context.newPage();
                await throttle(
                    await context.newCDPSession(page),
                    CONDITIONS[condition]
                );
                let requests = 0;
                let shown = false;
                page.on("request", () => {
                    if (!shown) requests++;
                });

                await page.goto(`${server.merchantUrl}/`, {
                    waitUntil: "commit",
                });
                const ready = await page.evaluate(async () => {
                    let client = window.FrakSetup?.client;
                    for (; !client; client = window.FrakSetup?.client)
                        await new Promise((r) => setTimeout(r, 5));
                    await Promise.all([
                        client.waitForConnection,
                        client.waitForSetup,
                    ]);
                    return performance.now();
                });
                const frame = page
                    .frames()
                    .find((f) => f.url().includes("/listener"));
                if (!frame)
                    throw new Error("no listener frame after client ready");

                const firedAt = await page.evaluate(
                    ({ action, args }) => {
                        const client = window.FrakSetup?.client;
                        const fire = window.FrakSetup?.core?.[action];
                        if (!client || !fire)
                            throw new Error(`FrakSetup.core.${action} missing`);
                        const at = performance.timeOrigin + performance.now();
                        fire(client, ...args).catch(() => {});
                        return at;
                    },
                    { action: spec.action, args: [...spec.args] as unknown[] }
                );
                // Polled inside the listener frame on each animation frame, on the shared epoch clock.
                const shownAt = await frame.evaluate(async (selector) => {
                    const deadline = performance.now() + 30_000;
                    for (;;) {
                        const el = document.querySelector(selector);
                        if (el?.checkVisibility())
                            return performance.timeOrigin + performance.now();
                        if (performance.now() > deadline)
                            throw new Error(`${selector} never visible`);
                        await new Promise((r) => requestAnimationFrame(r));
                    }
                }, spec.selector);
                shown = true;
                const heap = await frame.evaluate(
                    () => performance.memory.usedJSHeapSize
                );
                const blocking = await page.evaluate(
                    () => window.__uphillBlocking
                );

                if (flow === "sharing")
                    write(`${condition}: client-ready ${ready.toFixed(1)}ms`);
                write(
                    `${condition}: open-time ${flow} ${(shownAt - firedAt).toFixed(1)}ms`
                );
                write(
                    `${condition}: blocking-time ${flow} ${blocking.toFixed(1)}ms`
                );
                write(`${condition}: requests ${flow} ${requests}`);
                write(`${condition}: listener-heap ${flow} ${heap}B`);
                // Analytics calls still in flight would otherwise fulfill on a closed context.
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
