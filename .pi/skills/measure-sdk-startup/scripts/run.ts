/**
 * measure-sdk-startup: time the Frak web SDK and listener of a deployed stage
 * from a synthetic merchant page, cold then warm and nav, desktop and mobile-like.
 *
 *   bun scripts/run.ts --merchant <domain> [--stage prod|dev] [--runs N]
 *                      [--conditions desktop,mobile] [--label NAME] [--evidence DIR]
 */
import {
    appendFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import type {
    BrowserContext,
    CDPSession,
    Page,
    Request as PlaywrightRequest,
    Response as PlaywrightResponse,
} from "@playwright/test";
import {
    type FrakStage,
    STAGE_ORIGINS,
} from "../../../../apps/shopify/scripts/stageArtifacts.ts";
import { type Hosts, type Req, report, type Visit } from "./report.ts";

const PORT = 8443;
// The backend answers 429 past 60 requests a minute per IP on /user/merchant/*.
const MERCHANT_CALLS_PER_MIN = 34;

const { values: opts } = parseArgs({
    options: {
        merchant: { type: "string" },
        stage: { type: "string", default: "prod" },
        runs: { type: "string", default: "15" },
        conditions: { type: "string", default: "desktop,mobile" },
        label: { type: "string", default: "run" },
        evidence: { type: "string" },
    },
});

function die(msg: string): never {
    console.error(`measure-sdk-startup: ${msg}`);
    process.exit(2);
}

type Condition = Visit["condition"];
type Kind = Visit["kind"];

if (!Object.hasOwn(STAGE_ORIGINS, opts.stage))
    die(`unknown --stage: ${opts.stage}`);
const { sdk, wallet, backend } = STAGE_ORIGINS[opts.stage as FrakStage];
const hosts: Hosts = { sdk, wallet, backend };
const merchant: string =
    opts.merchant ??
    die("pass --merchant <domain>, a merchant registered on the stage");
const runs = Number(opts.runs);
if (!Number.isInteger(runs) || runs < 1) die(`bad --runs: ${opts.runs}`);
const conditions = opts.conditions.split(",") as Condition[];
if (!conditions.every((c) => c === "desktop" || c === "mobile"))
    die(`bad --conditions: ${opts.conditions}`);

const merchantCalls: number[] = [Date.now()];
const resolved = await fetch(
    `${hosts.backend}/user/merchant/resolve?domain=${merchant}`
);
if (!resolved.ok)
    die(
        `${merchant} does not resolve on ${opts.stage}: HTTP ${resolved.status}`
    );
const { allowedDomains = [] } = (await resolved.json()) as {
    allowedDomains?: string[];
};
if (!allowedDomains.includes(merchant))
    die(
        `${merchant} is not in its allowedDomains (${allowedDomains}), so the listener would refuse the page`
    );

const repo = resolve(join(import.meta.dir, "../../../.."));
const { chromium } = createRequire(join(repo, "apps/wallet/package.json"))(
    "@playwright/test"
) as typeof import("@playwright/test");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const evidence = resolve(
    opts.evidence ??
        join(repo, ".pi/verify-evidence", `${stamp}-sdk-startup-${opts.label}`)
);
if (existsSync(evidence)) die(`evidence dir exists: ${evidence}`);
mkdirSync(evidence, { recursive: true });
const evidenceBase = join(repo, ".pi/verify-evidence");
if (existsSync(evidenceBase))
    writeFileSync(join(evidenceBase, ".gitignore"), "*\n");

const certDir = mkdtempSync(join(tmpdir(), "sdk-startup-cert-"));
const openssl = Bun.spawnSync(
    ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1"]
        .concat([
            "-keyout",
            join(certDir, "key.pem"),
            "-out",
            join(certDir, "cert.pem"),
        ])
        .concat([
            "-subj",
            `/CN=${merchant}`,
            "-addext",
            `subjectAltName=DNS:${merchant}`,
        ])
);
if (openssl.exitCode !== 0) die(`openssl: ${openssl.stderr.toString()}`);

// The theme block's shape: head hints, the SDK pointer, FrakSetup, one share button.
const page = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Frak startup check</title>
<link rel="dns-prefetch" href="${hosts.sdk}"><link rel="preconnect" href="${hosts.sdk}">
<link rel="dns-prefetch" href="https://cdn.jsdelivr.net"><link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="dns-prefetch" href="${hosts.wallet}"><link rel="preconnect" href="${hosts.wallet}">
<link rel="dns-prefetch" href="${hosts.backend}"><link rel="preconnect" href="${hosts.backend}" crossorigin>
<link rel="modulepreload" href="${hosts.sdk}/loader.js">
<script src="${hosts.sdk}/components.js" defer></script>
<script>window.FrakSetup = { config: {
  env: { wallet: "${hosts.wallet}", backend: "${hosts.backend}" },
  metadata: { name: "Frak startup check" },
  domain: window.location.host,
  waitForBackendConfig: false,
  rewardReminder: { enabled: true },
} };</script></head><body><main><h1>Produit</h1><frak-button-share></frak-button-share></main></body></html>`;

// Runs in every frame. Marks are epoch ms, so the page and the listener frame share one clock.
const INIT = `(() => {
  const seen = new Set();
  const mark = (k) => { if (seen.has(k)) return; seen.add(k); window.__frakMark(k, performance.timeOrigin + performance.now()); };
  if (location.origin === "${hosts.wallet}") {
    const visible = (sel) => { const e = document.querySelector(sel); return !!e && e.getBoundingClientRect().width > 0; };
    const tick = () => { if (visible('[data-testid="sharing-copy"]')) mark("sharingCta"); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    return;
  }
  if (location.hostname !== "${merchant}") return;
  const src = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "src");
  Object.defineProperty(HTMLIFrameElement.prototype, "src", { ...src, set(v) {
    if (String(v).startsWith("${hosts.wallet}")) mark("iframeSrc");
    src.set.call(this, v);
  } });
  addEventListener("message", (e) => {
    if (e.origin === "${hosts.wallet}" && e.data && e.data.iframeLifecycle === "connected") mark("connected");
  });
  addEventListener("frak:client", async () => {
    mark("ready");
    try { await window.FrakSetup.core.getMerchantInformation(window.FrakSetup.client); mark("firstRpc"); }
    catch (err) { mark("rpcError"); console.error("first RPC failed", err); }
  }, { once: true });
  document.addEventListener("click", (e) => { if (e.composedPath().some((n) => n.localName === "frak-button-share")) mark("click"); }, true);
  const poll = () => {
    const el = document.querySelector("frak-button-share");
    const b = el && (el.querySelector("button") || (el.shadowRoot && el.shadowRoot.querySelector("button")));
    if (b && b.getBoundingClientRect().width > 0) {
      mark("button");
      // The default text holds {REWARD}; the amount ("5 €") replaces it once getMerchantInformation answers.
      if (/\\d/.test(b.textContent)) return mark("reward");
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
})();`;

const server = Bun.serve({
    hostname: "127.0.0.1",
    port: PORT,
    tls: {
        cert: Bun.file(join(certDir, "cert.pem")),
        key: Bun.file(join(certDir, "key.pem")),
    },
    fetch: () =>
        new Response(page, {
            headers: {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "no-store",
            },
        }),
});

const allowed = [hosts.sdk, hosts.wallet, hosts.backend]
    .map((u) => new URL(u).host)
    .concat("cdn.jsdelivr.net");
const gzCache = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let abortReason: string | null = null;

async function pace() {
    while (
        merchantCalls.filter((t) => t > Date.now() - 60_000).length >=
        MERCHANT_CALLS_PER_MIN
    )
        await sleep(2000);
}

async function waitFor(
    marks: Record<string, number>,
    keys: string[][],
    ms: number
) {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
        if (abortReason) throw new Error(abortReason);
        if (keys.every((any) => any.some((k) => k in marks))) return true;
        await sleep(50);
    }
    return false;
}

// Fires once the request is sent: it cannot block a write, only stop the run right after one.
function guardRequest(url: URL, method: string) {
    if (url.origin !== hosts.backend) return;
    if (url.pathname.startsWith("/user/merchant/"))
        merchantCalls.push(Date.now());
    if (!["GET", "HEAD", "OPTIONS"].includes(method))
        abortReason = `backend write ${method} ${url.pathname}, the run must stay read-only`;
}

async function gzipSize(url: URL, res: PlaywrightResponse | null) {
    if (!res || url.host === merchant || !url.pathname.endsWith(".js"))
        return null;
    if (!gzCache.has(url.href))
        gzCache.set(url.href, gzipSync(await res.body()).length);
    return gzCache.get(url.href) ?? null;
}

// One browser launch; `load` swaps the per-page fields, which the handlers read at event time.
type Session = {
    ctx: BrowserContext;
    tab: Page;
    cdp: CDPSession;
    since: number;
    marks: Record<string, number>;
    requests: Promise<Req>[];
    failed: Visit["failed"];
    measureGz: boolean;
};

function recordRequests(s: Session) {
    // A request that fails before reaching the network (DNS) reports startTime 0, so tag it with its page load instead.
    const issuedBy = new WeakMap<PlaywrightRequest, number>();
    s.ctx.on("request", (req) => {
        issuedBy.set(req, s.since);
        guardRequest(new URL(req.url()), req.method());
    });
    s.ctx.on("requestfailed", (req) => {
        if (issuedBy.get(req) !== s.since) return;
        s.failed.push({
            url: req.url(),
            error: req.failure()?.errorText ?? "",
        });
    });
    s.ctx.on("requestfinished", (req) => {
        const measureGz = s.measureGz;
        s.requests.push(
            (async () => {
                const res = await req.response();
                const t = req.timing();
                const sizes = await req.sizes().catch(() => null);
                const url = new URL(req.url());
                if (url.origin === hosts.backend && res?.status() === 429)
                    abortReason = `HTTP 429 on ${url.pathname}`;
                return {
                    url: url.href,
                    host: url.host,
                    method: req.method(),
                    status: res?.status() ?? null,
                    start: t.startTime,
                    ttfb: t.startTime + t.responseStart,
                    end: t.startTime + t.responseEnd,
                    connect:
                        t.connectStart >= 0
                            ? t.connectEnd - t.connectStart
                            : null,
                    body: sizes?.responseBodySize ?? null,
                    headers: sizes?.responseHeadersSize ?? null,
                    gz: measureGz ? await gzipSize(url, res) : null,
                };
            })()
        );
    });
}

async function launch(dir: string, condition: Condition): Promise<Session> {
    const rules = [
        `MAP ${merchant} 127.0.0.1:${PORT}`,
        ...allowed.map((h) => `EXCLUDE ${h}`),
        "MAP * ~NOTFOUND",
    ];
    const ctx = await chromium.launchPersistentContext(dir, {
        channel: "chromium",
        ignoreHTTPSErrors: true,
        // Chromium honours <link rel=preconnect> only in a real profile with background networking on.
        ignoreDefaultArgs: ["--disable-background-networking"],
        args: [`--host-resolver-rules=${rules.join(", ")}`].concat(
            condition === "mobile" ? ["--disable-site-isolation-trials"] : []
        ),
        viewport:
            condition === "mobile"
                ? { width: 390, height: 844 }
                : { width: 1280, height: 800 },
    });
    const tab = ctx.pages()[0] ?? (await ctx.newPage());
    const cdp = await ctx.newCDPSession(tab);
    if (condition === "mobile")
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const s: Session = {
        ctx,
        tab,
        cdp,
        since: 0,
        marks: {},
        requests: [],
        failed: [],
        measureGz: false,
    };
    await ctx.exposeBinding(
        "__frakMark",
        (_source, key: string, at: number) => {
            // A mark from the page being navigated away from must not fill the next page's slot.
            if (at >= s.since) s.marks[key] ??= at;
        }
    );
    await ctx.addInitScript(INIT);
    recordRequests(s);
    return s;
}

async function load(
    s: Session,
    run: number,
    condition: Condition,
    kind: Kind
): Promise<Visit> {
    await pace();
    s.since = Date.now();
    s.marks = {};
    s.requests = [];
    s.failed = [];
    s.measureGz = condition === "desktop" && kind === "cold" && run < 2;
    const { tab, cdp, marks } = s;

    let error: string | null = null;
    let timeOrigin = Number.NaN;
    try {
        await tab.goto(`https://${merchant}/produit`, { waitUntil: "commit" });
        timeOrigin = await tab.evaluate(() => performance.timeOrigin);
        if (
            !(await waitFor(
                marks,
                [["ready"], ["firstRpc", "rpcError"]],
                30_000
            ))
        )
            throw new Error("client never ready");
        if (!(await waitFor(marks, [["button"]], 10_000)))
            throw new Error("share button never rendered");
        await tab.locator("frak-button-share button").click();
        if (!(await waitFor(marks, [["sharingCta"]], 20_000)))
            throw new Error("sharing page never shown");
        await sleep(500);
    } catch (e) {
        error = e instanceof Error ? e.message : String(e);
    }
    const { targetInfos } = await cdp.send("Target.getTargets");
    const oopif = targetInfos.some(
        (t) => t.type === "iframe" && t.url.startsWith(hosts.wallet)
    );
    const settled = (await Promise.all(s.requests)).filter(
        (x) => x.start >= s.since
    );

    const rel = Object.fromEntries(
        Object.entries(marks).map(([k, v]) => [k, v - timeOrigin])
    );
    return {
        run,
        stage: opts.stage,
        hosts,
        condition,
        kind,
        error: error ?? (marks.rpcError ? "first RPC failed" : null),
        oopif,
        marks: rel,
        timeOrigin,
        uiStart: marks.click ?? null,
        uiMs:
            marks.click && marks.sharingCta
                ? marks.sharingCta - marks.click
                : null,
        requests: settled,
        failed: s.failed,
    };
}

console.log(
    `measure-sdk-startup: ${opts.stage}, merchant ${merchant}, ${runs} runs x [${conditions}], evidence ${evidence}`
);
const results = join(evidence, "results.jsonl");
const rows: Visit[] = [];
outer: for (let run = 0; run < runs; run++) {
    for (const condition of run % 2 ? [...conditions].reverse() : conditions) {
        const dir = mkdtempSync(join(tmpdir(), "sdk-startup-profile-"));
        try {
            // warm relaunches the profile (new session); nav is the next page in the same tab.
            for (const kinds of [["cold"], ["warm", "nav"]] as const) {
                const s = await launch(dir, condition);
                try {
                    for (const kind of kinds) {
                        const v = await load(s, run, condition, kind);
                        rows.push(v);
                        appendFileSync(results, `${JSON.stringify(v)}\n`);
                        const m = v.marks;
                        console.log(
                            `run ${run} ${condition.padEnd(7)} ${kind.padEnd(4)} ${v.error ?? "ok"}: ready ${m.ready?.toFixed(0)} rpc ${m.firstRpc?.toFixed(0)} button ${m.button?.toFixed(0)} reward ${m.reward?.toFixed(0)} sharing ${v.uiMs?.toFixed(0)}`
                        );
                        if (abortReason) break outer;
                    }
                } finally {
                    await s.ctx.close();
                }
            }
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    }
}
server.stop(true);
rmSync(certDir, { recursive: true, force: true });

const summary = report(rows);
writeFileSync(join(evidence, "summary.txt"), `${summary}\n`);
console.log(`\n${summary}`);
if (abortReason) die(`stopped: ${abortReason}`);
process.exit(rows.some((r) => r.error) ? 1 : 0);
