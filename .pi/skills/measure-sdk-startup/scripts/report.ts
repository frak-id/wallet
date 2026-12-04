/**
 * Summarize a measure-sdk-startup results.jsonl: milestones, cold critical
 * path, bytes per group, JS bytes per step.
 *
 *   bun scripts/report.ts <results.jsonl>
 */
import { readFileSync } from "node:fs";

export type Hosts = { sdk: string; wallet: string; backend: string };
export type Req = {
    url: string;
    host: string;
    method: string;
    status: number | null;
    start: number;
    ttfb: number;
    end: number;
    connect: number | null;
    body: number | null;
    headers: number | null;
    gz: number | null;
};
export type Visit = {
    run: number;
    stage: string;
    hosts: Hosts;
    condition: "desktop" | "mobile";
    kind: "cold" | "warm" | "nav";
    error: string | null;
    oopif: boolean;
    marks: Record<string, number>;
    timeOrigin: number;
    uiStart: number | null;
    uiMs: number | null;
    requests: Req[];
    failed: { url: string; error: string }[];
};

export const quantile = (xs: number[], p: number) => {
    const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
    if (!s.length) return Number.NaN;
    const i = (s.length - 1) * p;
    const lo = Math.floor(i);
    return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};
export const cell = (xs: number[], digits = 0) =>
    xs.some(Number.isFinite)
        ? `${quantile(xs, 0.5).toFixed(digits)} [${quantile(xs, 0.25).toFixed(digits)}–${quantile(xs, 0.75).toFixed(digits)}]`
        : "-";
const kb = (bytes: number) => bytes / 1024;
const transferred = (reqs: Req[]) =>
    kb(reqs.reduce((s, x) => s + (x.body ?? 0) + (x.headers ?? 0), 0));
const host = (url: string) => new URL(url).host;

function group(r: Visit, x: Req) {
    if (x.host === host(r.hosts.sdk) || x.host === "cdn.jsdelivr.net")
        return "sdk";
    if (x.host === host(r.hosts.wallet)) return "listener";
    if (x.host === host(r.hosts.backend)) return "backend";
    return "page";
}
const isListenerDoc = (r: Visit, x: Req) =>
    x.host === host(r.hosts.wallet) &&
    /^\/listener\/?$/.test(new URL(x.url).pathname);
const beforeClick = (r: Visit, x: Req) =>
    r.uiStart === null || x.start < r.uiStart;

const MILESTONES: [string, (r: Visit) => number][] = [
    ["iframe.src set", (r) => r.marks.iframeSrc],
    [
        "listener HTML first byte",
        (r) => {
            const doc = r.requests.find((x) => isListenerDoc(r, x));
            return doc ? doc.ttfb - r.timeOrigin : Number.NaN;
        },
    ],
    ["listener connected", (r) => r.marks.connected],
    ["client ready (frak:client)", (r) => r.marks.ready],
    ["first RPC answered", (r) => r.marks.firstRpc],
    ["share button visible", (r) => r.marks.button],
    ["share button shows the reward", (r) => r.marks.reward],
    ["click → sharing CTA visible (Δ)", (r) => r.uiMs ?? Number.NaN],
];

const PATH_STEPS: [string, (r: Visit, x: Req) => boolean][] = [
    [
        "SDK pointer components.js",
        (r, x) => x.url === `${r.hosts.sdk}/components.js`,
    ],
    [
        "jsDelivr components loader.js",
        (_r, x) => /components@[^/]+\/cdn\/loader\.js$/.test(x.url),
    ],
    [
        "backend /user/merchant/resolve",
        (_r, x) => x.url.includes("/user/merchant/resolve"),
    ],
    ["listener HTML", isListenerDoc],
    [
        "listener common-*.js",
        (_r, x) => x.url.includes("/listener/assets/common-"),
    ],
    [
        "listener ui-runtime-*.js (preload)",
        (_r, x) => /\/listener\/assets\/ui-runtime-.*\.js$/.test(x.url),
    ],
    [
        "backend estimated-rewards (1st)",
        (_r, x) => x.url.includes("/user/merchant/estimated-rewards"),
    ],
];

function criticalPath(rs: Visit[], out: string[]) {
    const events: [number, string][] = [];
    for (const [name, test] of PATH_STEPS) {
        const hits = rs.flatMap((r) => {
            const x = r.requests
                .filter((q) => test(r, q))
                .sort((a, b) => a.start - b.start)[0];
            return x ? [{ r, x }] : [];
        });
        if (!hits.length) continue;
        const at = (k: "start" | "ttfb" | "end") =>
            quantile(
                hits.map(({ r, x }) => x[k] - r.timeOrigin),
                0.5
            );
        const conn = quantile(
            hits.map(({ x }) => x.connect ?? Number.NaN),
            0.5
        );
        const how = Number.isFinite(conn)
            ? `new connection ${conn.toFixed(0)} ms`
            : "reused connection or cache";
        events.push([
            at("start"),
            `    ${name.padEnd(36)} ${at("start").toFixed(0).padStart(4)} → ${at("ttfb").toFixed(0).padStart(4)} → ${at("end").toFixed(0).padStart(4)}  (${how})`,
        ]);
    }
    for (const [name, f] of MILESTONES.slice(0, -1)) {
        if (name.startsWith("listener HTML")) continue;
        const v = quantile(rs.map(f), 0.5);
        events.push([
            v,
            `    * ${name.padEnd(34)} ${v.toFixed(0).padStart(4)}`,
        ]);
    }
    out.push("  critical path, median ms: start → first byte → end");
    for (const [, line] of events.sort((a, b) => a[0] - b[0])) out.push(line);
}

function requestLines(rs: Visit[], out: string[]) {
    const line = (label: string, pick: (r: Visit) => Req[]) =>
        out.push(
            `  ${label.padEnd(22)} requests ${cell(rs.map((r) => pick(r).length))}, KB transferred ${cell(
                rs.map((r) => transferred(pick(r))),
                1
            )}`
        );
    for (const g of ["sdk", "listener", "backend"])
        line(`before click ${g}`, (r) =>
            r.requests.filter((x) => group(r, x) === g && beforeClick(r, x))
        );
    line("after click listener", (r) =>
        r.requests.filter(
            (x) => group(r, x) === "listener" && !beforeClick(r, x)
        )
    );
}

function connectLines(rs: Visit[], out: string[]) {
    const byHost = new Map<string, number[]>();
    for (const r of rs)
        for (const x of r.requests)
            if (x.connect !== null && group(r, x) !== "page")
                byHost.set(x.host, [...(byHost.get(x.host) ?? []), x.connect]);
    for (const [h, c] of byHost)
        out.push(
            `  TCP+TLS connect ${h.padEnd(24)} ${cell(c, 1)} ms (n=${c.length})`
        );
}

function jsBytes(r: Visit, out: string[]) {
    const connected = r.timeOrigin + r.marks.connected;
    const js = (pred: (x: Req) => boolean) =>
        r.requests.filter((x) => x.gz !== null && pred(x));
    const listener = (x: Req) => group(r, x) === "listener";
    const parts: [string, Req[]][] = [
        ["SDK (pointer, loader, components)", js((x) => group(r, x) === "sdk")],
        [
            "listener up to connected",
            js((x) => listener(x) && x.start < connected),
        ],
        [
            "listener after connected, before click",
            js((x) => listener(x) && x.start >= connected && beforeClick(r, x)),
        ],
        ["listener after click", js((x) => listener(x) && !beforeClick(r, x))],
    ];
    const sum = (xs: Req[], k: "gz" | "body") =>
        kb(xs.reduce((s, x) => s + (x[k] ?? 0), 0))
            .toFixed(2)
            .padStart(7);
    out.push(`  run ${r.run}`);
    for (const [name, xs] of parts)
        out.push(
            `    ${name.padEnd(40)} ${sum(xs, "gz")} | ${sum(xs, "body")}  (${xs.length} files)`
        );
}

function section(rs: Visit[], out: string[]) {
    if (!rs.length) return;
    const { condition, kind } = rs[0];
    out.push(
        `\n## ${condition} ${kind}: ${rs.length} visits, ms from navigation start, median [p25–p75]`
    );
    for (const [name, f] of MILESTONES)
        out.push(`  ${name.padEnd(32)} ${cell(rs.map(f))}`);
    requestLines(rs, out);
    if (kind !== "cold") return;
    connectLines(rs, out);
    criticalPath(rs, out);
}

export function report(rows: Visit[]): string {
    const ok = rows.filter((r) => !r.error);
    const out = [
        `${rows.length} visits, ${rows.length - ok.length} with errors`,
    ];
    for (const r of rows.filter((v) => v.error))
        out.push(`  run ${r.run} ${r.condition} ${r.kind}: ${r.error}`);
    const failed = rows.flatMap((r) =>
        r.failed.map((f) => `${host(f.url)} (${f.error})`)
    );
    out.push(`failed requests: ${[...new Set(failed)].join(", ") || "none"}`);
    const isolation = rows.filter(
        (r) => r.oopif !== (r.condition === "desktop")
    ).length;
    out.push(
        `site isolation as intended: ${isolation ? `NO in ${isolation} visits` : "yes"}`
    );

    for (const condition of ["desktop", "mobile"] as const)
        for (const kind of ["cold", "warm", "nav"] as const)
            section(
                ok.filter((r) => r.condition === condition && r.kind === kind),
                out
            );

    out.push("\n## JS bytes, desktop cold: KB gzip -6 | KB transferred body");
    for (const r of ok)
        if (r.requests.some((x) => x.gz !== null)) jsBytes(r, out);
    const calls = rows.flatMap((r) =>
        r.requests
            .filter((x) => group(r, x) === "backend")
            .map((x) => `${x.method} ${new URL(x.url).pathname}`)
    );
    out.push(`\nbackend calls: ${[...new Set(calls)].join(", ")}`);
    return out.join("\n");
}

if (import.meta.main) {
    const file = process.argv[2];
    if (!file) {
        console.error("usage: bun scripts/report.ts <results.jsonl>");
        process.exit(2);
    }
    const rows = readFileSync(file, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l) as Visit);
    console.log(report(rows));
}
