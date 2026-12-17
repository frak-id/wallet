/** measure-sdk-startup compare: SDK and listener builds side by side on shaped networks. */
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
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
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
import {
    brotli,
    type ListenerFiles,
    mirrorListener,
    type Reply,
    readListenerBuild,
    serveListener,
} from "./listenerArm.ts";
import { NETWORKS, startShapingProxy } from "./shaper.ts";

const USAGE = `bun compare.ts --merchant <domain> --arms <arm>,<arm>,... [options]

An arm is name=<sdk>[+<listener>]; the first arm is the baseline.
  <sdk>        a built sdk/components/cdn directory, or "real" for the stage's published SDK
  <listener>   omitted: the stage's deployed listener, over the network
               mirror: the stage's deployed listener, served from this machine
               <dir>: an apps/listener build directory (bun run --cwd apps/listener build),
                      served from this machine at the stage's wallet origin under /listener
  e.g. --arms deployed=real+mirror,local=real+/tmp/listener-dist
  Only arms served the same way (all mirror/dir, or all without) compare like with like.

Options:
  --stage dev|prod                 default dev
  --networks fast,fast4g,slow4g    default all three
  --conditions desktop,mobile      default both
  --runs N                         default 6
  --click-delay MS | --no-click    default 1000: click the share button and time the dialog
  --no-page-merchant-id            as for run.ts
  --label NAME  --evidence DIR     where results.jsonl and summary.md go
`;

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
        help: { type: "boolean", short: "h", default: false },
        ...PAGE_OPTIONS,
    },
});

if (opts.help) {
    console.log(USAGE);
    process.exit(0);
}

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
// `real` serves the stage's published SDK from the real SDK origin and jsDelivr.
// An arm with a `listener` serves it from this machine at the wallet origin; without one the stage's is tunnelled.
type Arm = {
    name: string;
    version: string;
    files: Map<string, Uint8Array>;
    real?: boolean;
    listener?: ListenerFiles;
};
let mirrored: Promise<ListenerFiles> | undefined;
function listenerFor(spec: string) {
    if (spec !== "mirror") return readListenerBuild(spec, stage.backend);
    mirrored ??= mirrorListener(stage.wallet);
    return mirrored;
}

async function parseArm(spec: string): Promise<Arm> {
    const [name, build = ""] = spec.split("=");
    const plus = build.indexOf("+");
    const sdk = plus < 0 ? build : build.slice(0, plus);
    const listenerSpec = plus < 0 ? undefined : build.slice(plus + 1);
    if (!name || !sdk || listenerSpec === "")
        die(`bad arm ${spec}: want name=<sdk>[+<listener>], see --help`);
    const listener =
        listenerSpec === undefined
            ? undefined
            : await listenerFor(listenerSpec);
    if (sdk === "real")
        return { name, version: "", files: new Map(), real: true, listener };
    if (!existsSync(join(sdk, "components.js")))
        die(`bad arm ${spec}: ${sdk} holds no components.js`);
    const shim = readFileSync(join(sdk, "components.js"), "utf8");
    const version =
        shim.match(/components@([^/"'`]+)\/cdn\/loader\.js/)?.[1] ??
        die(`${sdk}/components.js names no components@<version> loader`);
    const files = new Map<string, Uint8Array>();
    for (const file of readdirSync(sdk))
        files.set(file, brotli(readFileSync(join(sdk, file))));
    return { name, version, files, listener };
}

const arms: Arm[] = [];
for (const spec of (opts.arms ?? die("pass --arms, see --help")).split(","))
    arms.push(await parseArm(spec));
if (arms.length < 2) die("pass at least two arms; the first is the baseline");
if (arms.some((a) => a.listener) && arms.some((a) => !a.listener))
    console.log(
        `note: ${arms.filter((a) => !a.listener).map((a) => a.name)} use the deployed listener over the network, the others serve one from this machine; only compare their listener timings with arms served the same way`
    );

const guard = readOnlyGuard(stage.backend);
const merchantId = await guard.assertMerchant(merchant, opts.stage);
const evidence = evidenceDir(opts.evidence, `sdk-compare-${opts.label}`);
const walletHost = new URL(stage.wallet).host;
const cert = selfSignedCert([merchant, sdkHost, CDN, walletHost]);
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
const unserved = new Set<string>();
function respond(host: string, path: string): Reply {
    if (host === walletHost && arm.listener) {
        const reply = serveListener(arm.listener, path);
        if (reply) return reply;
        unserved.add(`${arm.name} ${path}`);
    }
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
            (host === walletHost && arm.listener) ||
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

// One frame's Resource Timing, ms from the page's navigation start.
async function frameTimings(
    frame: { evaluate<R>(fn: () => R): Promise<R> },
    pageOrigin: number
) {
    const { origin, entries } = await frame.evaluate(() => ({
        origin: performance.timeOrigin,
        entries: [
            ...performance.getEntriesByType("navigation"),
            ...performance.getEntriesByType("resource"),
        ].map((e) => {
            const r = e as PerformanceResourceTiming;
            return {
                url: r.name,
                start: r.startTime,
                connectStart: r.connectStart,
                connectEnd: r.connectEnd,
                requestStart: r.requestStart,
                responseStart: r.responseStart,
                end: r.responseEnd,
                bytes: r.transferSize,
                initiator: r.initiatorType,
            };
        }),
    }));
    const rel = (t: number) => Math.round(origin + t - pageOrigin);
    const phase = (t: number) => (t ? rel(t) : 0);
    return entries.map((e) => ({
        ...e,
        start: rel(e.start),
        connectStart: phase(e.connectStart),
        connectEnd: phase(e.connectEnd),
        requestStart: phase(e.requestStart),
        responseStart: phase(e.responseStart),
        end: rel(e.end),
    }));
}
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
                const pageErrors: string[] = [];
                ctx.on("response", (res) => {
                    const url = new URL(res.url());
                    guard.onResponse(url, res.status());
                    if (
                        res.status() >= 400 &&
                        (url.host === walletHost || url.host === merchant) &&
                        url.pathname !== "/favicon.ico"
                    )
                        pageErrors.push(`HTTP ${res.status()} ${url.pathname}`);
                });
                await ctx.addInitScript(INIT);
                const tab = ctx.pages()[0] ?? (await ctx.newPage());
                tab.on("pageerror", (e) => pageErrors.push(e.message));
                tab.on("console", (m) => {
                    if (
                        m.type() === "error" &&
                        !m.text().startsWith("Failed to load resource")
                    )
                        pageErrors.push(`console: ${m.text()}`);
                });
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
                const resources = await frameTimings(
                    tab.mainFrame(),
                    timeOrigin
                );
                const listenerResources = (
                    await Promise.all(
                        tab
                            .frames()
                            .filter((f) => f.url().startsWith(stage.wallet))
                            .map((f) =>
                                frameTimings(f, timeOrigin).catch(() => [])
                            )
                    )
                ).flat();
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
                    walletHost,
                    pageErrors,
                    resources,
                    listenerResources,
                    load1: loadavg()[0],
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
if (unserved.size) {
    console.log(`listener paths the arm does not hold: ${[...unserved]}`);
    failures++;
}
server.close();
proxy.stop(true);
rmSync(cert.dir, { recursive: true, force: true });

const summary = compareReport(results);
writeFileSync(join(evidence, "summary.md"), summary);
console.log(`\n${summary}\nevidence: ${evidence}`);
if (guard.abortReason) die(`stopped: ${guard.abortReason}`);
process.exit(failures ? 1 : 0);
