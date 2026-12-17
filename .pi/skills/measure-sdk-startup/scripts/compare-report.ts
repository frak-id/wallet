/**
 * Summarize a compare.ts results.jsonl: medians per network and condition, the
 * first arm as baseline. Usage: bun scripts/compare-report.ts <results.jsonl>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { cell, quantile } from "./report.ts";

/** One Resource Timing entry, ms from the page's navigation start. */
export type ResourceTiming = {
    url: string;
    start: number;
    connectStart: number;
    connectEnd: number;
    requestStart: number;
    responseStart: number;
    end: number;
    bytes: number;
    initiator: string;
};

export type CompareVisit = {
    arm: string;
    network: string;
    condition: "desktop" | "mobile";
    run: number;
    /** First time of each mark, ms from navigation start. */
    marks: Record<string, number>;
    /** Per host: [ms from navigation start, bytes] as the shaped link delivered them. */
    downBytes: Record<string, [number, number][]>;
    walletHost: string;
    pageErrors: string[];
    resources?: ResourceTiming[];
    /** The listener frame's own requests. */
    listenerResources?: ResourceTiming[];
    /** One-minute load average when the visit finished. */
    load1?: number;
};

type Metric = [label: string, value: (v: CompareVisit) => number | undefined];

const since = (from: string, to: string) => (v: CompareVisit) =>
    v.marks[from] === undefined || v.marks[to] === undefined
        ? undefined
        : v.marks[to] - v.marks[from];

const listenerKb =
    (until: (v: CompareVisit) => number | undefined) => (v: CompareVisit) => {
        const at = until(v);
        if (at === undefined) return undefined;
        const bytes = v.downBytes[v.walletHost] ?? [];
        return (
            bytes.filter(([t]) => t <= at).reduce((s, [, n]) => s + n, 0) / 1024
        );
    };

const METRICS: Metric[] = [
    [
        "iframe start",
        (v) => v.marks["iframe start"] ?? v.marks["iframe start (no clientId)"],
    ],
    ["listener connected", (v) => v.marks["listener connected"]],
    ["client ready", (v) => v.marks["client ready"]],
    ["button visible", (v) => v.marks.button],
    ["reward shown", (v) => v.marks.reward],
    ["listener KB before button", listenerKb((v) => v.marks.button)],
    ["click → sharing dialog", since("click", "sharing dialog")],
    ["listener KB, whole visit", listenerKb(() => Infinity)],
];

const signed = (x: number) =>
    Number.isFinite(x) ? `${x > 0 ? "+" : ""}${Math.round(x)}` : "-";

function armColumn(
    label: string,
    value: Metric[1],
    arm: CompareVisit[],
    base: CompareVisit[]
) {
    const values = (vs: CompareVisit[]) =>
        vs.map(value).filter((x): x is number => x !== undefined);
    const delta = quantile(values(arm), 0.5) - quantile(values(base), 0.5);
    if (label.includes("KB")) return `${cell(values(arm))} (${signed(delta)})`;
    const paired = arm.flatMap((v) => {
        const x = value(v);
        const b = base.find((c) => c.run === v.run);
        const y = b && value(b);
        return x === undefined || y === undefined ? [] : [[x, y]];
    });
    const earlier = paired.filter(([x, y]) => x < y).length;
    return `${cell(values(arm))} (${signed(delta)}, ${earlier}/${paired.length})`;
}

export function compareReport(resultsPath: string): string {
    const visits: CompareVisit[] = readFileSync(resultsPath, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    const arms = [...new Set(visits.map((v) => v.arm))];
    const [base, ...others] = arms;
    const out: string[] = [
        `Baseline: ${base}. Medians in ms from navigation start, [p25–p75]; Δ is the median change; "earlier" counts runs where the arm beat the baseline.`,
    ];
    const groups = [
        ...new Set(visits.map((v) => `${v.network}/${v.condition}`)),
    ];
    for (const group of groups) {
        const inGroup = visits.filter(
            (v) => `${v.network}/${v.condition}` === group
        );
        const byArm = (arm: string) => inGroup.filter((v) => v.arm === arm);
        out.push(
            `\n### ${group}\n`,
            `| | ${base} | ${others.map((o) => `${o} (Δ, earlier)`).join(" | ")} |`,
            `|---|---|${others.map(() => "---").join("|")}|`
        );
        for (const [label, value] of METRICS) {
            const baseValues = byArm(base)
                .map(value)
                .filter((x): x is number => x !== undefined);
            const columns = others.map((arm) =>
                armColumn(label, value, byArm(arm), byArm(base))
            );
            out.push(
                `| ${label} | ${cell(baseValues)} | ${columns.join(" | ")} |`
            );
        }
        const missing = arms
            .map(
                (arm) =>
                    `${arm} ${byArm(arm).filter((v) => v.marks.reward === undefined).length}/${byArm(arm).length}`
            )
            .join(", ");
        const errors = inGroup.filter((v) => v.pageErrors.length).length;
        const load = quantile(
            inGroup.flatMap((v) => (v.load1 === undefined ? [] : [v.load1])),
            0.5
        );
        out.push(
            `\nno reward: ${missing} · visits with page errors: ${errors} · median load average ${Number.isFinite(load) ? load.toFixed(1) : "-"}`
        );
        const messages = new Set(inGroup.flatMap((v) => v.pageErrors));
        if (messages.size)
            out.push(`page errors: ${[...messages].slice(0, 5).join(" | ")}`);
    }
    return `${out.join("\n")}\n`;
}

if (import.meta.main) {
    const path = process.argv[2] ?? "";
    const summary = compareReport(path);
    writeFileSync(join(dirname(path), "summary.md"), summary);
    console.log(summary);
}
