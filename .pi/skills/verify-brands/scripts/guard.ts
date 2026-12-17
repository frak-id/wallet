import type { BrowserContext, Request } from "@playwright/test";
import {
    merchantWindow,
    SAFE_METHODS,
} from "../../measure-sdk-startup/scripts/harness.ts";
import { type Arm, serveArm } from "./arm.ts";

const ANALYTICS = /(^|\.)(posthog\.com|openpanel\.dev)$|^e\.frak\.id$|^op\./;
const COMMERCE_WRITE =
    /^\/(cart(\/(add|change|update|clear))?|checkout|account|contact|search\/suggest.*|wp-json\/wc\/store\/v1\/(cart|checkout).*|\?wc-ajax=.*|panier|commande|connexion|authentification)(\.js)?$/i;

export const isFrakHost = (host: string) =>
    host === "frak.id" ||
    host.endsWith(".frak.id") ||
    host.endsWith("frak-labs.com");
const isSdkRequest = (u: URL) =>
    isFrakHost(u.hostname) ||
    (u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("@frak-labs"));

export type Logged = { method: string; url: string; frame?: string };
export type VisitLog = {
    abortedWrites: Logged[];
    abortedMerchantWrites: Logged[];
    blockedAnalytics: string[];
    servedLocal: { url: string; source: string; bytes: number }[];
    /** SDK or listener paths the arm lacks. Any entry fails the visit. */
    missing: string[];
    frakRequests: { url: string; status?: number; failed?: string }[];
};
export const newLog = (): VisitLog => ({
    abortedWrites: [],
    abortedMerchantWrites: [],
    blockedAnalytics: [],
    servedLocal: [],
    missing: [],
    frakRequests: [],
});

export type Guard = {
    stop: string | null;
    merchantCallCount: number;
    runAbortedWrites: (Logged & { visit: string })[];
    install: (
        ctx: BrowserContext,
        arm: Arm,
        log: VisitLog,
        visit: string
    ) => Promise<void>;
};

export function createGuard(): Guard {
    const merchantCalls = merchantWindow();
    const guard: Guard = {
        stop: null,
        merchantCallCount: 0,
        runAbortedWrites: [],
        install,
    };

    async function pace() {
        await merchantCalls.wait();
        merchantCalls.record();
        guard.merchantCallCount++;
    }

    function watch(ctx: BrowserContext, log: VisitLog) {
        ctx.on("request", (req) => {
            const u = new URL(req.url());
            if (isSdkRequest(u) && !ANALYTICS.test(u.hostname))
                log.frakRequests.push({ url: req.url() });
        });
        ctx.on("response", (res) => {
            const u = new URL(res.url());
            const hit = log.frakRequests.find(
                (r) => r.url === res.url() && r.status === undefined
            );
            if (hit) hit.status = res.status();
            if (isFrakHost(u.hostname) && res.status() === 429)
                guard.stop = `HTTP 429 on ${u.host}${u.pathname}`;
        });
        ctx.on("requestfailed", (req) => {
            const hit = log.frakRequests.find(
                (r) =>
                    r.url === req.url() &&
                    r.failed === undefined &&
                    r.status === undefined
            );
            if (hit) hit.failed = req.failure()?.errorText ?? "failed";
        });
    }

    function refuse(req: Request, log: VisitLog, visit: string): boolean {
        const url = new URL(req.url());
        const method = req.method();
        const entry = {
            method,
            url: req.url(),
            frame: req.frame().url().slice(0, 120),
        };
        if (ANALYTICS.test(url.hostname)) {
            log.blockedAnalytics.push(`${method} ${req.url()}`);
            return true;
        }
        if (SAFE_METHODS.has(method)) return false;
        if (isFrakHost(url.hostname)) {
            log.abortedWrites.push(entry);
            guard.runAbortedWrites.push({ ...entry, visit });
            const hit = log.frakRequests.find((r) => r.url === req.url());
            if (hit) hit.failed = "aborted by guard";
            return true;
        }
        const pageHost = new URL(req.frame().page().url()).hostname;
        if (url.hostname !== pageHost || !COMMERCE_WRITE.test(url.pathname))
            return false;
        log.abortedMerchantWrites.push(entry);
        return true;
    }

    function install(
        ctx: BrowserContext,
        arm: Arm,
        log: VisitLog,
        visit: string
    ) {
        watch(ctx, log);
        return ctx.route("**/*", async (route) => {
            const req = route.request();
            if (refuse(req, log, visit)) return route.abort("blockedbyclient");
            const url = new URL(req.url());
            const served = serveArm(arm, url);
            if (served?.kind === "missing") {
                log.missing.push(served.reason);
                return route.fulfill({ status: 404, body: "not in arm" });
            }
            if (served) {
                const body = Buffer.from(served.body);
                log.servedLocal.push({
                    url: req.url().split("#")[0],
                    source: served.source,
                    bytes: body.length,
                });
                return route.fulfill({
                    status: 200,
                    headers: served.headers,
                    body,
                });
            }
            if (
                isFrakHost(url.hostname) &&
                url.pathname.startsWith("/user/merchant/")
            )
                await pace();
            return route.continue();
        });
    }

    return guard;
}
