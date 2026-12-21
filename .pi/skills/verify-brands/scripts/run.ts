import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
    chromium,
    die,
    evidenceDir,
} from "../../measure-sdk-startup/scripts/harness.ts";
import { type Arm, parseArm } from "./arm.ts";
import { type Brand, type Discovered, discover, listBrands } from "./brands.ts";
import { createGuard } from "./guard.ts";
import { summarize } from "./summary.ts";
import { type Visit, visit } from "./visit.ts";

const USAGE = `bun .pi/skills/verify-brands/scripts/run.ts --arm <name>=<cdn dir>[+<listener dir>] [--arm ...] [options]

  --arm name=real                    the live SDK and listener, no swap
  --arm name=<cdn dir>+<listener>    serve <cdn dir> (sdk/components/cdn) for sdk.frak.id/{components,loader}.js and
                                     the jsDelivr @frak-labs/components package, and <listener> (apps/listener dist,
                                     built with BACKEND_URL=https://backend.frak.id) for wallet.frak.id/listener/**.
                                     Either side may be "real"; "+<listener>" may be left out.
  --runs N                           visits per brand and arm (default 1)
  --brands a,b                       brand slugs or domains from frak.id/brands (default all)
  --product slug=<url>               use this product page for a brand whose discovery fails (repeatable)
  --inject-share                     add a <frak-button-share> to a page that has none, so the share flow still runs
  --label NAME                       evidence goes to .pi/verify-evidence/<utc>-brands-<label>/ (default: check)

Exit: 0 every visit ok or no Frak on the page, 1 a visit failed (arm lacks a file, swap not proven, sharing page
missing, brand unreachable), 2 bad arguments or a stop (HTTP 429 from a Frak host).
`;

const { values: o } = parseArgs({
    options: {
        arm: { type: "string", multiple: true },
        runs: { type: "string", default: "1" },
        brands: { type: "string" },
        product: { type: "string", multiple: true },
        "inject-share": { type: "boolean", default: false },
        label: { type: "string", default: "check" },
        help: { type: "boolean", short: "h", default: false },
    },
});
if (o.help) {
    console.log(USAGE);
    process.exit(0);
}
const runs = Number(o.runs);
if (!Number.isInteger(runs) || runs < 1) die(`bad --runs ${o.runs}`);
if (!o.arm?.length) die("pass at least one --arm, see --help");
if (!Bun.which("magick"))
    die(
        "ImageMagick is required for the pixel diffs: `brew install imagemagick`"
    );
const overrides = new Map(
    (o.product ?? []).map((p) => {
        const eq = p.indexOf("=");
        if (eq <= 0 || !URL.canParse(p.slice(eq + 1)))
            die(`bad --product ${p}: want slug=<url>`);
        return [p.slice(0, eq), p.slice(eq + 1)] as const;
    })
);

const arms: Arm[] = [];
for (const spec of o.arm) arms.push(await parseArm(spec));
if (new Set(arms.map((a) => a.name)).size !== arms.length)
    die("arm names must be unique");

const only = o.brands?.split(",");
const listed = (await listBrands().catch((e) => die(String(e.message)))).filter(
    (b) => !only || only.includes(b.slug) || only.includes(b.domain)
);
if (!listed.length) die(`no brand on frak.id/brands matches ${o.brands}`);
const discovered: Discovered[] = await Promise.all(
    listed.map((b) => discover(b, overrides.get(b.slug)))
);
const brands: Brand[] = discovered.flatMap((d) => (d.ok ? [d.brand] : []));

const evidence = evidenceDir(undefined, `brands-${o.label}`);
writeFileSync(
    join(evidence, "discovery.json"),
    `${JSON.stringify(discovered, null, 2)}\n`
);
for (const d of discovered)
    console.log(
        d.ok
            ? `${d.brand.slug}: ${d.brand.page} ${d.brand.url} (${d.brand.how})`
            : `${d.brand.slug}: discovery failed: ${d.reason}`
    );

const guard = createGuard();
const browser = await chromium.launch({ channel: "chromium", headless: true });
const session = {
    browser,
    guard,
    evidence,
    injectShare: o["inject-share"] as boolean,
};
const results: Visit[] = [];
for (let run = 0; run < runs && !guard.stop; run++) {
    for (const brand of brands) {
        // Rotate which arm goes first so no arm always loads first.
        for (let i = 0; i < arms.length && !guard.stop; i++) {
            const arm = arms[(i + run) % arms.length];
            const v = await visit(session, arm, brand, run);
            results.push(v);
            appendFileSync(
                join(evidence, "results.jsonl"),
                `${JSON.stringify(v)}\n`
            );
            const comps = [...new Set(v.elements.map((e) => e.tag))];
            console.log(
                `${brand.slug} ${arm.name} run ${run}: ${v.status} elements=[${comps}] reward=${v.rewardShown} share=${v.share.tried ? v.share.sharingCopy : "-"} aborted=${v.log.abortedWrites.length} local=${v.log.servedLocal.length}${v.reasons.length ? ` (${v.reasons.join("; ")})` : ""}`
            );
        }
    }
}
await browser.close();

const summary = join(evidence, "summary.md");
writeFileSync(
    summary,
    summarize({
        evidence,
        label: o.label as string,
        arms,
        results,
        guard,
        runs,
        discovered,
    })
);
console.log(`\nevidence: ${evidence}\nsummary:  ${summary}`);
if (guard.stop) die(`stopped: ${guard.stop}`);
const failed = results.some(
    (r) => r.status === "failed" || r.status === "share-failed"
);
process.exit(failed || discovered.some((d) => !d.ok) ? 1 : 0);
