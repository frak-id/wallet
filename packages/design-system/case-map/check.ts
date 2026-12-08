import { type ChildProcess, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import process from "node:process";
import { chromium } from "playwright";
import { caseMap } from "./case-map";

const root = new URL("..", import.meta.url).pathname;

type IndexEntry = { type: string; id: string };
type GalleryCases = Map<string, string[]>;

function run(command: string, args: string[], env: NodeJS.ProcessEnv = {}) {
    return spawn(command, args, {
        cwd: root,
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "inherit"],
    });
}

async function finish(child: ChildProcess, what: string) {
    child.stdout?.resume();
    const code = await new Promise((resolve) => child.once("exit", resolve));
    if (code !== 0) throw new Error(`${what} exited with ${code}`);
}

async function freePort() {
    const server = createServer();
    await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve)
    );
    const address = server.address();
    await new Promise((resolve) => server.close(resolve));
    if (typeof address === "string" || !address) throw new Error("no port");
    return address.port;
}

async function waitFor(url: string, server: ChildProcess) {
    for (let attempt = 0; attempt < 150; attempt++) {
        if (server.exitCode !== null) throw new Error("gallery server exited");
        try {
            if ((await fetch(url)).ok) return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 200));
        }
    }
    throw new Error(`${url} never answered`);
}

async function readGallery(): Promise<GalleryCases> {
    const port = await freePort();
    const env = { GALLERY_PORT: String(port) };
    const config = ["--config", "gallery/vite.config.ts"];
    const vite = `${root}node_modules/.bin/vite`;
    await finish(run(vite, ["build", ...config], env), "gallery build");
    const server = run(vite, ["preview", ...config], env);
    try {
        const url = `http://127.0.0.1:${port}/`;
        await waitFor(url, server);
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage({
                viewport: { width: 600, height: 900 },
            });
            await page.goto(url);
            await page.waitForFunction(() => {
                const sections = [
                    ...document.querySelectorAll("[data-gallery-section]"),
                ];
                return (
                    sections.length > 0 &&
                    sections.every((s) =>
                        s.querySelector("[data-gallery-case]")
                    )
                );
            });
            const sections = await page.evaluate(() =>
                [...document.querySelectorAll("[data-gallery-section]")].map(
                    (section) => ({
                        id: section.getAttribute("data-gallery-section") ?? "",
                        cases: [
                            ...section.querySelectorAll("[data-gallery-case]"),
                        ].map((c) => c.getAttribute("data-gallery-case") ?? ""),
                    })
                )
            );
            return new Map(sections.map((s) => [s.id, s.cases]));
        } finally {
            await browser.close();
        }
    } finally {
        server.kill();
    }
}

async function readStories() {
    await finish(run("bun", ["run", "storybook:build"]), "storybook build");
    const index: { entries: Record<string, IndexEntry> } = JSON.parse(
        readFileSync(`${root}storybook-static/index.json`, "utf8")
    );
    return new Set(
        Object.values(index.entries)
            .filter((entry) => entry.type === "story")
            .map((entry) => entry.id)
    );
}

function findGaps(gallery: GalleryCases, stories: Set<string>) {
    const keys = [...gallery].flatMap(([section, cases]) =>
        cases.map((name) => `${section}:${name}`)
    );
    const present = new Set(keys);
    const unmapped = keys.filter((key) => !(key in caseMap));
    const stale = Object.keys(caseMap).filter((key) => !present.has(key));
    const unknownStories = Object.entries(caseMap).flatMap(([key, ids]) =>
        [ids]
            .flat()
            .flatMap((id) => (stories.has(id) ? [] : [`${key} -> ${id}`]))
    );
    const duplicates = keys.filter((key, i) => keys.indexOf(key) !== i);
    return { keys, unmapped, stale, unknownStories, duplicates };
}

function printList(title: string, items: string[]) {
    if (items.length === 0) return;
    console.log(`\n${title} (${items.length}):`);
    for (const item of items) console.log(`  ${item}`);
}

const gallery = await readGallery();
const stories = await readStories();
const gaps = findGaps(gallery, stories);

printList("gallery case with no row", gaps.unmapped);
printList("row for a case that no longer exists", gaps.stale);
printList("row naming a story that does not exist", gaps.unknownStories);
printList("gallery case key appearing twice", gaps.duplicates);

const failures =
    gaps.unmapped.length +
    gaps.stale.length +
    gaps.unknownStories.length +
    gaps.duplicates.length;
console.log(
    `\ngallery: ${gallery.size} sections, ${gaps.keys.length} cases; case map: ${Object.keys(caseMap).length} rows; storybook: ${stories.size} stories`
);
console.log(
    failures === 0 ? "case map ok" : `case map FAILED (${failures} gaps)`
);
process.exit(failures === 0 ? 0 : 1);
