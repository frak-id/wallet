import { spawnSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { type DevServer, startDevServer } from "./devServer";
import { scenarios } from "./scenarios";
import { type Lang, loadTranslations, record, type Size } from "./studio";

const APP_DIR = resolve(import.meta.dirname, "../..");
const BROWSER_LOCALES: Record<Lang, string> = { fr: "fr-FR", en: "en-US" };

const USAGE = `Records tutorial videos of the business dashboard (demo mode, hermetic).

Usage: bun run videos [scenario...] [options]

  scenario          one or more names (default: all)
  --locale fr,en    app language(s) to record (default: fr)
  --size WxH        video and viewport size (default: 1280x800)
  --out DIR         output directory (default: scripts/tutorial-videos/out)
  --url URL         reuse a running \`vite dev\` of apps/business instead of starting one
  --headed          show the browser
  --list            list the scenarios`;

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        locale: { type: "string", default: "fr" },
        size: { type: "string", default: "1280x800" },
        out: { type: "string", default: join(import.meta.dirname, "out") },
        url: { type: "string" },
        headed: { type: "boolean", default: false },
        list: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
    },
});

function fail(message: string): never {
    console.error(`${message}\n\n${USAGE}`);
    process.exit(2);
}

function parseSize(text: string): Size {
    const match = text.match(/^(\d+)x(\d+)$/);
    if (!match) fail(`--size takes WIDTHxHEIGHT, got "${text}"`);
    return { width: Number(match[1]), height: Number(match[2]) };
}

function parseLangs(text: string): Lang[] {
    return text.split(",").map((value) => {
        const lang = value.trim().slice(0, 2).toLowerCase();
        if (lang !== "fr" && lang !== "en")
            fail(`--locale takes fr and/or en, got "${value}"`);
        return lang;
    });
}

/** H.264 MP4 without the frames recorded before the scenario's start mark; false when ffmpeg is missing. */
function toMp4(webm: string, mp4: string, trimStartSec: number): boolean {
    const { error, status } = spawnSync(
        "ffmpeg",
        [
            ...[
                "-y",
                "-loglevel",
                "error",
                "-ss",
                trimStartSec.toFixed(2),
                "-i",
                webm,
            ],
            ...[
                "-c:v",
                "libx264",
                "-preset",
                "slow",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
            ],
            ...["-movflags", "+faststart", "-an", mp4],
        ],
        { stdio: "inherit" }
    );
    if (error) return false;
    if (status !== 0) throw new Error(`ffmpeg exited ${status} on ${webm}`);
    return true;
}

if (values.help) {
    console.log(USAGE);
    process.exit(0);
}
if (values.list) {
    for (const s of scenarios)
        console.log(`${s.name.padEnd(24)} ${s.description}`);
    process.exit(0);
}

const unknown = positionals.filter(
    (name) => !scenarios.some((s) => s.name === name)
);
if (unknown.length) fail(`Unknown scenario: ${unknown.join(", ")}`);
const selected = positionals.length
    ? scenarios.filter((s) => positionals.includes(s.name))
    : scenarios;
const size = parseSize(values.size);
const jobs = parseLangs(values.locale).flatMap((lang) => {
    const t = loadTranslations(APP_DIR, lang);
    return selected.map((scenario) => ({ lang, t, scenario }));
});
const outDir = resolve(values.out);
const rawDir = join(outDir, ".raw");
mkdirSync(rawDir, { recursive: true });

let server: DevServer | undefined;
let interrupted = false;
process.once("SIGINT", async () => {
    interrupted = true;
    await server?.stop();
    rmSync(rawDir, { recursive: true, force: true });
    process.exit(130);
});

const failures: string[] = [];
try {
    if (!values.url) {
        console.log("Starting vite dev for apps/business…");
        server = await startDevServer(APP_DIR);
    }
    const baseUrl = values.url ?? server?.url ?? "";
    const browser = await chromium.launch({ headless: !values.headed });
    let ffmpegMissing = false;

    for (const { lang, t, scenario } of jobs) {
        const outBase = join(outDir, `${scenario.name}.${lang}`);
        rmSync(`${outBase}.mp4`, { force: true });
        rmSync(`${outBase}.webm`, { force: true });
        process.stdout.write(`● ${scenario.name} (${lang}) … `);
        try {
            const take = await record({
                browser,
                baseUrl,
                size,
                lang,
                locale: BROWSER_LOCALES[lang],
                t,
                scenario,
                rawDir,
                outBase,
            });
            if (
                !ffmpegMissing &&
                toMp4(take.video, `${outBase}.mp4`, take.trimStartSec)
            ) {
                rmSync(take.video);
                console.log(`${outBase}.mp4`);
            } else {
                ffmpegMissing = true;
                renameSync(take.video, `${outBase}.webm`);
                console.log(`${outBase}.webm (untrimmed: ffmpeg not found)`);
            }
        } catch (error) {
            // Ctrl-C also reaches Chromium, which fails the scenario under way.
            if (interrupted) break;
            failures.push(`${scenario.name} (${lang})`);
            console.log(`FAILED, see ${outBase}.fail.*`);
            console.error(error);
        }
    }
    await browser.close();
} finally {
    await server?.stop();
    rmSync(rawDir, { recursive: true, force: true });
}

if (failures.length) {
    console.error(`\nFailed: ${failures.join(", ")}`);
    process.exit(1);
}
