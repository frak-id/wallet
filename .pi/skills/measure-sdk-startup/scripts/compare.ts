/**
 * measure-sdk-startup compare: two or more local `sdk/components/cdn` builds
 * against the stage's real listener and backend, on shaped networks.
 *
 *   bun scripts/compare.ts --merchant <domain> --arms base=<cdn dir>,new=<cdn dir>
 *       [--stage dev|prod] [--networks fast,fast4g,slow4g] [--conditions desktop,mobile]
 *       [--runs N] [--click-delay MS | --no-click] [--label NAME] [--evidence DIR]
 */
import {
    appendFileSync,
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import http2 from "node:http2";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { brotliCompressSync, constants } from "node:zlib";
import {
    type FrakStage,
    STAGE_ORIGINS,
} from "../../../../apps/shopify/scripts/stageArtifacts.ts";
import { type CompareVisit, compareReport } from "./compare-report.ts";
import {
    chromium,
    die,
    evidenceDir,
    merchantPage,
    PAGE_OPTIONS,
    readOnlyGuard,
    SHARE_BUTTON_POLL,
    selfSignedCert,
    sleep,
} from "./harness.ts";
import { NETWORKS, startShapingProxy } from "./shaper.ts";

const SERVER_PORT = 8446;
const PROXY_PORT = 8447;
const CDN = "cdn.jsdelivr.net";

const { values: opts } = parseArgs({
    options: {
        merchant: { type: "string" },
        arms: { type: "string" },
        stage: { type: "string", default: "dev" },
        networks: { type: "string", default: "fast,fast4g,slow4g" },
        conditions: { type: "string", default: "desktop,mobile" },
        runs: { type: "string", default: "6" },
        "click-delay": { type: "string", default: "1000" },
        "no-click": { type: "boolean", default: false },
        label: { type: "string", default: "compare" },
        evidence: { type: "string" },
        ...PAGE_OPTIONS,
    },
});

if (!Object.hasOwn(STAGE_ORIGINS, opts.stage))
    die(`unknown --stage: ${opts.stage}`);
const stage = STAGE_ORIGINS[opts.stage as FrakStage];
const sdkHost = new URL(stage.sdk).host;
const realHosts = [stage.wallet, stage.backend].map((u) => new URL(u).host);
const merchant =
    opts.merchant ??
    die("pass --merchant <domain>, a merchant registered on the stage");
const runs = Number(opts.runs);
if (!Number.isInteger(runs) || runs < 1) die(`bad --runs: ${opts.runs}`);
const clickDelay = opts["no-click"] ? undefined : Number(opts["click-delay"]);
const networks = opts.networks.split(",");
for (const n of networks) if (!NETWORKS[n]) die(`unknown network: ${n}`);
const conditions = opts.conditions.split(",") as CompareVisit["condition"][];
if (!conditions.every((c) => c === "desktop" || c === "mobile"))
    die(`bad --conditions: ${opts.conditions}`);

// Each arm is a built cdn dir; its components.js names the version its loader lives under.
// `name=real` serves the stage's published SDK from the real SDK origin and jsDelivr.
type Arm = {
    name: string;
    version: string;
    files: Map<string, Uint8Array>;
    real?: boolean;
};
const arms: Arm[] = (opts.arms ?? die("pass --arms name=<cdn dir>,..."))
    .split(",")
    .map((spec) => {
        const [name, dir] = spec.split("=");
        if (dir === "real")
            return { name, version: "", files: new Map(), real: true };
        if (!name || !dir || !existsSync(join(dir, "components.js")))
            die(`bad arm ${spec}: want name=<dir holding components.js>`);
        const shim = readFileSync(join(dir, "components.js"), "utf8");
        const version =
            shim.match(/components@([^/"'`]+)\/cdn\/loader\.js/)?.[1] ??
            die(`${dir}/components.js names no components@<version> loader`);
        const files = new Map<string, Uint8Array>();
        for (const file of readdirSync(dir))
            files.set(
                file,
                brotliCompressSync(readFileSync(join(dir, file)), {
                    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
                })
            );
        return { name, version, files };
    });
if (arms.length < 2) die("pass at least two arms; the first is the baseline");

const guard = readOnlyGuard(stage.backend);
const merchantId = await guard.assertMerchant(merchant, opts.stage);
const evidence = evidenceDir(opts.evidence, `sdk-compare-${opts.label}`);
const cert = selfSignedCert([merchant, sdkHost, CDN]);
const page = merchantPage(stage, "Frak startup compare", merchantId, opts);

let arm = arms[0];
const cdnBase = (a: Arm) =>
    `https://${CDN}/npm/@frak-labs/components@${a.version}/cdn`;
// timing-allow-origin, as jsDelivr sends it, so Resource Timing keeps each phase.
const js = {
    "content-type": "text/javascript; charset=utf-8",
    "access-control-allow-origin": "*",
    "timing-allow-origin": "*",
};
type Reply = {
    status: number;
    headers: Record<string, string>;
    body: string | Uint8Array;
};
function respond(host: string, path: string): Reply {
    if (host === sdkHost) {
        // What infra/sdk-pointer.ts serves: the published shim, and loader.js as a re-export.
        if (path === "/components.js")
            return {
                status: 200,
                headers: { ...js, "content-encoding": "br" },
                body: arm.files.get("components.js") ?? "",
            };
        if (path === "/loader.js")
            return {
                status: 200,
                headers: js,
                body: `export * from "${cdnBase(arm)}/loader.js";`,
            };
    }
    if (host === CDN) {
        const prefix = `/npm/@frak-labs/components@${arm.version}/cdn/`;
        const body =
            path.startsWith(prefix) && arm.files.get(path.slice(prefix.length));
        if (body)
            return {
                status: 200,
                headers: {
                    ...js,
                    "content-encoding": "br",
                    "cache-control": "public, max-age=31536000",
                },
                body,
            };
    }
    if (host === merchant && path === "/produit")
        return {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
            body: page,
        };
    return { status: 404, headers: {}, body: "not found" };
}
// HTTP/2 like jsDelivr and CloudFront: over HTTP/1.1 each lazy chunk would pay its own handshake.
const server = http2.createSecureServer({
    key: readFileSync(cert.key),
    cert: readFileSync(cert.cert),
    allowHTTP1: true,
});
server.on("request", (req, res) => {
    const authority = String(
        req.headers[":authority"] ?? req.headers.host ?? ""
    );
    const { status, headers, body } = respond(
        authority.split(":")[0],
        (req.url ?? "/").split("?")[0]
    );
    res.writeHead(status, headers);
    res.end(body);
});
server.listen(SERVER_PORT, "127.0.0.1");

let network = NETWORKS[networks[0]];
let downBytes: [number, string, number][] = [];
const proxy = startShapingProxy({
    port: PROXY_PORT,
    profile: () => network,
    route: (host, port) => {
        if (
            host === merchant ||
            (!arm.real && (host === sdkHost || host === CDN))
        )
            return { hostname: "127.0.0.1", port: SERVER_PORT };
        return realHosts.includes(host) || host === sdkHost || host === CDN
            ? { hostname: host, port }
            : null;
    },
    onDownBytes: (host, n) => downBytes.push([Date.now(), host, n]),
});

// Every frame: marks as epoch ms, so the page and the listener frame share one clock.
const INIT = `(() => {
  const seen = new Set();
  const mark = (name) => { if (seen.has(name)) return; seen.add(name); (window.__marks ??= []).push([performance.timeOrigin + performance.now(), name]); };
  if (location.origin === ${JSON.stringify(stage.wallet)}) {
    new MutationObserver(() => {
      const d = document.querySelector('[role="dialog"][aria-modal="true"]');
      if (d && d.textContent.trim().length > 20) mark("sharing dialog");
    }).observe(document, { childList: true, subtree: true, characterData: true });
    return;
  }
  if (location.hostname !== ${JSON.stringify(merchant)}) return;
  addEventListener("frak:client", () => mark("client ready"));
  addEventListener("message", (e) => {
    if (e.data?.iframeLifecycle === "connected") mark("listener connected");
  });
  document.addEventListener("click", () => mark("click"), { capture: true });
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.id === "frak-wallet" && n.tagName === "IFRAME") {
    mark("iframe start" + (/[?&]clientId=/.test(n.src) ? "" : " (no clientId)"));
  } }).observe(document, { childList: true, subtree: true });
  ${SHARE_BUTTON_POLL}
  pollShareButton(mark);
})();`;

type Marks = [number, string][];
const results = join(evidence, "results.jsonl");
let failures = 0;

for (let run = 0; run < runs && !guard.abortReason; run++) {
    for (const net of networks) {
        for (const condition of conditions) {
            network = NETWORKS[net];
            // Rotate the order so no arm always goes first.
            const order = arms.map((_, i) => arms[(i + run) % arms.length]);
            for (const a of order) {
                if (guard.abortReason) break;
                await guard.pace();
                arm = a;
                const profileDir = mkdtempSync(
                    join(tmpdir(), "sdk-compare-profile-")
                );
                const ctx = await chromium.launchPersistentContext(profileDir, {
                    channel: "chromium",
                    ignoreHTTPSErrors: true,
                    // Chromium honours <link rel=preconnect> only in a real profile with background networking on.
                    ignoreDefaultArgs: ["--disable-background-networking"],
                    args: [
                        `--proxy-server=http://127.0.0.1:${PROXY_PORT}`,
                        "--proxy-bypass-list=<-loopback>",
                        cert.chromeArg,
                    ].concat(
                        condition === "mobile"
                            ? ["--disable-site-isolation-trials"]
                            : []
                    ),
                    viewport:
                        condition === "mobile"
                            ? { width: 390, height: 844 }
                            : { width: 1280, height: 800 },
                });
                ctx.on("request", (req) =>
                    guard.onRequest(new URL(req.url()), req.method())
                );
                ctx.on("response", (res) =>
                    guard.onResponse(new URL(res.url()), res.status())
                );
                await ctx.addInitScript(INIT);
                const tab = ctx.pages()[0] ?? (await ctx.newPage());
                const pageErrors: string[] = [];
                tab.on("pageerror", (e) => pageErrors.push(e.message));
                if (condition === "mobile")
                    await (await ctx.newCDPSession(tab)).send(
                        "Emulation.setCPUThrottlingRate",
                        { rate: 4 }
                    );
                downBytes = [];
                await tab.goto(`https://${merchant}/produit`, {
                    waitUntil: "commit",
                    timeout: 60_000,
                });
                await tab
                    .waitForFunction(
                        () =>
                            document.readyState === "complete" &&
                            (window as { __marks?: Marks }).__marks?.some(
                                ([, n]) => n === "reward"
                            ),
                        null,
                        { timeout: 30_000, polling: 100 }
                    )
                    .catch(() => {});
                const collect = async () => {
                    const all: Marks = [];
                    for (const frame of tab.frames())
                        all.push(
                            ...(await frame
                                .evaluate(
                                    () =>
                                        (window as { __marks?: Marks })
                                            .__marks ?? []
                                )
                                .catch((): Marks => []))
                        );
                    return all;
                };
                let marks = await collect();
                if (clickDelay !== undefined && !guard.abortReason) {
                    await sleep(clickDelay);
                    await tab
                        .locator("frak-button-share button")
                        .click({ timeout: 10_000 })
                        .catch(() => {});
                    for (let i = 0; i < 200; i++) {
                        marks = await collect();
                        if (marks.some(([, n]) => n === "sharing dialog"))
                            break;
                        await sleep(50);
                    }
                }
                const timeOrigin = await tab.evaluate(
                    () => performance.timeOrigin
                );
                const since = (t: number) => Math.round(t - timeOrigin);
                const resources = await tab.evaluate(() =>
                    [
                        ...performance.getEntriesByType("navigation"),
                        ...performance.getEntriesByType("resource"),
                    ]
                        .map((e) => e as PerformanceResourceTiming)
                        .map((e) => ({
                            url: e.name,
                            start: Math.round(e.startTime),
                            connectStart: Math.round(e.connectStart),
                            connectEnd: Math.round(e.connectEnd),
                            requestStart: Math.round(e.requestStart),
                            responseStart: Math.round(e.responseStart),
                            end: Math.round(e.responseEnd),
                            bytes: e.transferSize,
                        }))
                );
                const hostsSeen = [...new Set(downBytes.map(([, h]) => h))];
                const visit: CompareVisit = {
                    arm: a.name,
                    network: net,
                    condition,
                    run,
                    marks: Object.fromEntries(
                        marks.map(([t, n]) => [n, since(t)])
                    ),
                    downBytes: Object.fromEntries(
                        hostsSeen.map((h) => [
                            h,
                            downBytes
                                .filter(([, x]) => x === h)
                                .map(([t, , n]): [number, number] => [
                                    since(t),
                                    n,
                                ]),
                        ])
                    ),
                    walletHost: new URL(stage.wallet).host,
                    pageErrors,
                    resources,
                };
                appendFileSync(results, `${JSON.stringify(visit)}\n`);
                if (!("reward" in visit.marks)) failures++;
                const m = visit.marks;
                const dialog =
                    m["sharing dialog"] !== undefined && m.click !== undefined
                        ? m["sharing dialog"] - m.click
                        : "—";
                console.log(
                    `${net}/${condition} run ${run} ${a.name}: iframe ${m["iframe start"] ?? m["iframe start (no clientId)"] ?? "—"} client ${m["client ready"] ?? "—"} button ${m.button ?? "—"} reward ${m.reward ?? "—"}${clickDelay === undefined ? "" : ` click→dialog ${dialog}`}`
                );
                await ctx.close();
                rmSync(profileDir, { recursive: true, force: true });
            }
        }
    }
}
server.close();
proxy.stop(true);
rmSync(cert.dir, { recursive: true, force: true });

const summary = compareReport(results);
writeFileSync(join(evidence, "summary.md"), summary);
console.log(`\n${summary}\nevidence: ${evidence}`);
if (guard.abortReason) die(`stopped: ${guard.abortReason}`);
process.exit(failures ? 1 : 0);
