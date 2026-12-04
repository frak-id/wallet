/** Cold page loads of a production build, read the way Lighthouse reads them. */
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { gzipSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { sumLongTasks, write } from "./lib.ts";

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

/** A file by its path, or the SPA's index.html for an extensionless route. */
export function spaFile(dist: URL, pathname: string): URL | null {
    const url = new URL(`.${pathname}`, dist);
    if (!url.href.startsWith(dist.href)) return null;
    if (extname(pathname)) return existsSync(url) ? url : null;
    return new URL("index.html", dist);
}

/** Serves `fileFor`'s files gzipped from loopback, as the production server compresses them. */
export function serveDist(fileFor: (pathname: string) => URL | null) {
    const gzipped = new Map<string, Blob>();
    const server = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(req) {
            const file = fileFor(new URL(req.url).pathname);
            if (!file) return new Response("not found", { status: 404 });
            const type =
                MIME[extname(file.pathname)] ?? "application/octet-stream";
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
    return {
        origin: `http://127.0.0.1:${server.port}`,
        stop: () => server.stop(true),
    };
}

// Paint, shift and long-task entries, buffered from navigation start.
export const OBSERVE_PAGE = `(() => {
    const m = (window.__uphill = { lcp: 0, cls: 0, blocking: 0 });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    ${sumLongTasks("m.blocking")}
})();`;

declare global {
    interface Window {
        __uphill: { lcp: number; cls: number; blocking: number };
    }
    interface Performance {
        memory: { usedJSHeapSize: number };
    }
}

/**
 * Opens `url` in `tab`, whose context ran OBSERVE_PAGE, and waits until `ready`, a page-side
 * expression for the first frame a user can act on. Writes the page's lines under `condition`.
 */
export async function measureLoad(
    tab: Page,
    url: string,
    ready: string,
    condition: string,
    name: string
) {
    // A page may never fire `load` (one carrying `returnScheme` does), so wait on content only.
    await tab.goto(url, { waitUntil: "commit" });
    const readyAt = await tab.evaluate(async (predicate) => {
        const check = new Function(`return Boolean(${predicate})`);
        const deadline = performance.now() + 30_000;
        while (!check()) {
            if (performance.now() > deadline)
                throw new Error(`not ready: ${predicate}`);
            await new Promise((r) => requestAnimationFrame(r));
        }
        return performance.now();
    }, ready);
    // Long tasks right after the first usable frame still block the first tap.
    await tab.waitForTimeout(500);
    const result = await tab.evaluate((at) => {
        const entries = [
            ...performance.getEntriesByType("navigation"),
            ...performance.getEntriesByType("resource"),
        ].filter((e) => e.startTime <= at) as PerformanceResourceTiming[];
        return {
            ...window.__uphill,
            requests: entries.length,
            bytes: entries.reduce((sum, e) => sum + e.encodedBodySize, 0),
            heap: performance.memory.usedJSHeapSize,
        };
    }, readyAt);

    write(`${condition}: ready-time ${name} ${readyAt.toFixed(1)}ms`);
    write(`${condition}: largest-paint ${name} ${result.lcp.toFixed(1)}ms`);
    write(
        `${condition}: blocking-time ${name} ${result.blocking.toFixed(1)}ms`
    );
    write(`${condition}: layout-shift ${name} ${result.cls.toFixed(4)}`);
    write(`${condition}: requests ${name} ${result.requests}`);
    write(`${condition}: page-bytes ${name} ${result.bytes}B`);
    write(`${condition}: js-heap ${name} ${result.heap}B`);
}
