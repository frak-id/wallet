import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Arm } from "./arm.ts";
import type { Discovered } from "./brands.ts";
import type { Guard } from "./guard.ts";
import type { Visit } from "./visit.ts";

const uniq = <T>(xs: T[]) => [...new Set(xs)];
const tags = (v: Visit) => uniq(v.elements.map((e) => e.tag)).sort();
const none = (lines: string[]) => (lines.length ? lines.join("\n") : "none");
const count = (xs: string[]) => {
    const n = new Map<string, number>();
    for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([k, c]) => `- ${c} x ${k}`);
};
const hostPath = (method: string, href: string) => {
    const u = new URL(href);
    return `${method} ${u.host}${u.pathname}`;
};

export type SummaryInput = {
    evidence: string;
    label: string;
    arms: Arm[];
    results: Visit[];
    guard: Guard;
    runs: number;
    discovered: Discovered[];
};

/** Pixels that differ between two PNGs (ImageMagick AE); "size" when their dimensions differ. */
function pixelDiff(a: string, b: string): number | "size" {
    const out = Bun.spawnSync([
        "magick",
        "compare",
        "-metric",
        "AE",
        a,
        b,
        "null:",
    ])
        .stderr.toString()
        .trim();
    return /^[\d.]+/.test(out)
        ? Math.round(Number(out.split(/\s/)[0]))
        : "size";
}

/** Smallest to largest difference between any two runs of one arm: the page moving on its own. */
function withinArm(vs: Visit[], file: string, root: string): string {
    const files = vs
        .map((v) => join(root, v.dir, file))
        .filter((p) => existsSync(p));
    if (files.length < 2) return "1 run";
    const diffs = files.flatMap((a, i) =>
        files.slice(i + 1).map((b) => pixelDiff(a, b))
    );
    const nums = diffs.filter((d): d is number => d !== "size");
    const range = nums.length
        ? `${Math.min(...nums)}–${Math.max(...nums)}`
        : "";
    return diffs.includes("size") ? `${range} +size` : range;
}

type Pair = { base: Visit[]; other: Visit[] };

function pxCell(p: Pair, file: string, root: string): string {
    const a = p.base.find((v) => v.run === 0);
    const b = p.other.find((v) => v.run === 0);
    if (!a?.screenshots.includes(file) || !b?.screenshots.includes(file))
        return "n/a";
    const cross = pixelDiff(join(root, a.dir, file), join(root, b.dir, file));
    const base = withinArm(p.base, file, root);
    const other = withinArm(p.other, file, root);
    return `${cross} [${a.arm} ${base}, ${b.arm} ${other}]`;
}

function armRow(vs: Visit[]): string {
    const n = vs.length;
    const k = (f: (v: Visit) => boolean) => `${vs.filter(f).length}/${n}`;
    const sum = (f: (v: Visit) => number) => vs.reduce((s, v) => s + f(v), 0);
    const comps =
        (uniq(vs.flatMap(tags)).join(", ") || "none") +
        (vs.some((v) => v.injected) ? " (share button injected)" : "");
    const share = vs.some((v) => v.share.tried)
        ? k((v) => v.share.sharingCopy)
        : "-";
    const own = sum((v) => v.frakErrors.filter((e) => !e.guardInduced).length);
    const induced = sum(
        (v) => v.frakErrors.filter((e) => e.guardInduced).length
    );
    return [
        uniq(vs.map((v) => v.status)).join("/"),
        comps,
        k((v) => v.rewardShown),
        share,
        `${own}${induced ? ` (+${induced} guard-induced)` : ""}`,
        sum((v) => v.merchantErrors.length),
        sum((v) => v.log.abortedWrites.length),
        Math.round(sum((v) => v.log.servedLocal.length) / n),
    ].join(" | ");
}

const keyOf = (e: { tag: string; index: number }) => `${e.tag}#${e.index}`;

function compareRow(
    brand: string,
    arm: Arm,
    pair: Pair,
    root: string
): string | undefined {
    const first = pair.base.find((r) => r.run === 0);
    const v = pair.other.find((r) => r.run === 0);
    if (!first || !v) return undefined;
    const keys = uniq([...first.elements, ...v.elements].map(keyOf));
    const textOf = (r: Visit, key: string) =>
        r.elements.find((e) => keyOf(e) === key)?.text;
    const sameText = keys.filter(
        (x) => textOf(first, x) === textOf(v, x)
    ).length;
    const sameDom = keys.filter(
        (x) => first.htmlSha[x] === v.htmlSha[x]
    ).length;
    const elementShots = first.screenshots
        .filter((s) => s.startsWith("el-") && v.screenshots.includes(s))
        .map((s) => `${s.slice(3, -4)}=${pxCell(pair, s, root)}`)
        .join("; ");
    const [a, b] = [first.share.dialogText, v.share.dialogText];
    const dialog =
        a === undefined && b === undefined
            ? "n/a"
            : a === b
              ? "same"
              : "differs";
    const components =
        tags(first).join("+") === tags(v).join("+")
            ? "same"
            : `differs (${tags(first)} vs ${tags(v)})`;
    return `| ${brand} | ${arm.name} | ${components} | ${sameText}/${keys.length} | ${sameDom}/${keys.length} | ${elementShots || "n/a"} | ${pxCell(pair, "sharing.png", root)} | ${dialog} |`;
}

function compareSection(results: Visit[], arms: Arm[], root: string): string[] {
    const out = [
        "",
        `## Arm against arm (${arms[0].name} is the baseline; run 0 of each)`,
        "",
        "Pixel differences are ImageMagick AE counts. Brackets give the run-to-run range inside each arm: live pages move (merchant popups, carousels), so an arm-against-arm count is a regression signal only when it exceeds the ranges.",
        "",
        "| brand | arm | components | element text | element DOM | element px diff | sharing page px diff | sharing text |",
        "|---|---|---|---|---|---|---|---|",
    ];
    for (const brand of uniq(results.map((r) => r.brand))) {
        const of = (arm: Arm) =>
            results.filter((r) => r.brand === brand && r.arm === arm.name);
        for (const arm of arms.slice(1)) {
            const row = compareRow(
                brand,
                arm,
                { base: of(arms[0]), other: of(arm) },
                root
            );
            if (row) out.push(row);
        }
    }
    return out;
}

function brandsSection(discovered: Discovered[], results: Visit[]): string[] {
    const out = [
        "## Brands",
        "",
        "| brand | page | found by | note |",
        "|---|---|---|---|",
    ];
    const notes: string[] = [];
    for (const d of discovered) {
        if (!d.ok) {
            out.push(
                `| ${d.brand.slug} | - | - | discovery failed: ${d.reason} |`
            );
            continue;
        }
        const b = d.brand;
        const vs = results.filter((r) => r.brand === b.slug);
        const noFrak = vs.length > 0 && vs.every((v) => v.status === "no-frak");
        const note = [
            b.passwordProtected && "password-protected storefront",
            noFrak && "loads no Frak",
        ]
            .filter(Boolean)
            .join(", ");
        if (note) notes.push(`- ${b.slug} (${b.domain}): ${note}`);
        out.push(`| ${b.slug} | ${b.url} | ${b.how} | ${note} |`);
    }
    out.push("", "Reported, not failed:", "", none(notes));
    return out;
}

function perBrandSection(results: Visit[], arms: Arm[]): string[] {
    const out = [
        "",
        "## Per brand",
        "",
        "Cells cover all runs of the arm: status | components | reward shown | sharing-copy visible after the share click | Frak errors | merchant errors | aborted Frak writes | files served locally per visit.",
        "",
        "| brand | arm | status | components | reward | share | Frak err | merchant err | aborted | local |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ];
    for (const brand of uniq(results.map((r) => r.brand)))
        for (const arm of arms) {
            const vs = results.filter(
                (r) => r.brand === brand && r.arm === arm.name
            );
            if (vs.length)
                out.push(`| ${brand} | ${arm.name} | ${armRow(vs)} |`);
        }
    return out;
}

function guardSections(results: Visit[], guard: Guard): string[] {
    const errs = results.flatMap((r) =>
        r.frakErrors
            .slice(0, 3)
            .map(
                (e) =>
                    `- ${r.brand} ${r.arm} #${r.run}${e.guardInduced ? " [guard-induced]" : ""}: ${e.text}${e.url ? ` (${e.url})` : ""}`
            )
    );
    const merchantWrites = results.flatMap((r) =>
        r.log.abortedMerchantWrites.map(
            (w) => `${r.brand} ${w.method} ${w.url}`
        )
    );
    const blocked = results.flatMap((r) =>
        r.log.blockedAnalytics.map((b) =>
            hostPath(...(b.split(" ") as [string, string]))
        )
    );
    return [
        "",
        "## Frak errors (first 3 per visit)",
        "",
        none(errs),
        "",
        "## Aborted Frak writes (non-GET to a Frak host; never left the browser)",
        "",
        none(
            count(guard.runAbortedWrites.map((w) => hostPath(w.method, w.url)))
        ),
        "",
        "## Aborted merchant cart, checkout and account writes",
        "",
        none(count(merchantWrites)),
        "",
        "## Blocked analytics requests (PostHog, OpenPanel, e.frak.id; never sent)",
        "",
        none(count(blocked)),
    ];
}

function servedSection(results: Visit[], arms: Arm[]): string[] {
    const out = [
        "",
        "## Files served from the arm (first visit per arm and brand)",
        "",
    ];
    for (const arm of arms.filter((x) => x.cdn || x.listener))
        for (const brand of uniq(results.map((r) => r.brand))) {
            const r = results.find(
                (x) =>
                    x.arm === arm.name &&
                    x.brand === brand &&
                    x.log.servedLocal.length
            );
            if (!r) continue;
            const listener = r.log.servedLocal.filter((s) =>
                s.url.includes("/listener")
            );
            out.push(
                `- ${arm.name} ${brand}: ${r.log.servedLocal.length - listener.length} SDK files, ${listener.length} listener files`
            );
        }
    return out;
}

function failedSection(results: Visit[], discovered: Discovered[]): string[] {
    const failed = results
        .filter((r) => r.status === "failed" || r.status === "share-failed")
        .map(
            (r) =>
                `- ${r.brand} ${r.arm} #${r.run}: ${r.status}: ${r.reasons.join("; ")}`
        );
    const lost = discovered.flatMap((d) =>
        d.ok ? [] : [`- ${d.brand.slug}: discovery failed: ${d.reason}`]
    );
    return ["", "## Failed", "", none([...failed, ...lost])];
}

export function summarize(a: SummaryInput): string {
    const { results, arms, guard } = a;
    const out: string[] = [
        `# Brand-site check: ${a.label}`,
        "",
        `Visits: ${results.length}, runs per brand and arm: ${a.runs}, desktop 1280x900.`,
        `Frak \`/user/merchant/*\` requests sent: ${guard.merchantCallCount}${guard.stop ? `. **Stopped: ${guard.stop}**` : ""}.`,
        "",
        "## Arms",
        "",
    ];
    for (const arm of arms) {
        const sdk = arm.cdn
            ? `SDK from \`${arm.cdn.dir}\` (shim names components@${arm.cdn.version}, ${arm.cdn.files.size} files)`
            : "live SDK (network)";
        const lis = arm.listener
            ? `listener from \`${arm.listener.dir}\` (${arm.listener.files.size} files)`
            : "live listener (network)";
        out.push(`- **${arm.name}**: ${sdk}; ${lis}.`);
    }
    out.push(
        "",
        ...brandsSection(a.discovered, results),
        ...perBrandSection(results, arms)
    );
    if (arms.length > 1) out.push(...compareSection(results, arms, a.evidence));
    out.push(
        ...guardSections(results, guard),
        ...servedSection(results, arms),
        ...failedSection(results, a.discovered)
    );
    return `${out.join("\n")}\n`;
}
