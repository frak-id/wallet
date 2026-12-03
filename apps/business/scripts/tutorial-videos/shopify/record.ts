import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import {
    concatMp4,
    installCursor,
    type Lang,
    type Point,
    type Size,
    saveFailureArtifacts,
    type Translate,
    toMp4,
} from "../common";
import { type Admin, type ShopifyApp, unverifiedAdminStrings } from "./admin";
import { launchShopifyChrome } from "./chrome";
import {
    createShopifyStudio,
    type Segment,
    type ShopifyScenario,
    type ShopifyStudio,
} from "./studio";

export type ShopifyRun = {
    scenario: ShopifyScenario;
    store: string;
    lang: Lang;
    shopifyApp: ShopifyApp;
    /** Segment to start re-recording from; earlier clips are kept. */
    from?: string;
    /** Last segment to record; later clips are kept. */
    to?: string;
    /** Undo the store changes of the segments about to be recorded first (their `reset`). */
    reset: boolean;
    size: Size;
    profile: string;
    outDir: string;
    t: Translate;
    admin: Admin;
    block: ShopifyStudio["block"];
};

type Mark = {
    id: string;
    startSec: number;
    endSec: number;
    /** Where the cursor was when the segment ended. */
    cursor: Point;
};

const cursorFile = (clipsDir: string, id: string) =>
    join(clipsDir, `${id}.json`);

/** The cursor position the clip of `id` ended on, when that clip was recorded. */
function readCursor(clipsDir: string, id: string): Point | undefined {
    const file = cursorFile(clipsDir, id);
    return existsSync(file)
        ? (JSON.parse(readFileSync(file, "utf8")) as Point)
        : undefined;
}

/** The merchant clicks links that open a new tab; the video follows them in the one page that is recorded. */
function followNewTabs(context: BrowserContext, page: Page) {
    context.on("page", async (tab) => {
        if (tab === page) return;
        try {
            await tab.waitForURL((url) => url.href !== "about:blank");
            const url = tab.url();
            await tab.close();
            await page.goto(url);
        } catch (error) {
            // An unhandled rejection here would end the process before the passed clips are cut.
            console.warn("Could not follow a new tab:", error);
        }
    });
}

/** Fails before any segment when the profile is logged out, blocked by Cloudflare, in the wrong language, or not a dev store. */
async function preflight(page: Page, run: ShopifyRun) {
    const home = `https://admin.shopify.com/store/${run.store}`;
    await page.goto(home);
    await page
        .getByRole("navigation")
        .first()
        .waitFor({ timeout: 45_000 })
        .catch((cause) => {
            throw new Error(
                `The Shopify admin did not load (stopped on ${page.url()}). If that is a login or a "Verify you are human" page, run \`bun run videos:shopify --login\` and log in.`,
                { cause }
            );
        });
    if (!page.url().startsWith(home)) {
        throw new Error(
            `Expected ${home}, got ${page.url()}. Does this account have access to ${run.store}?`
        );
    }
    const storeButton = page
        .getByRole("button")
        .filter({ has: page.getByText(run.store, { exact: true }) });
    const devBadge = storeButton.getByText(run.admin("devStoreBadge"), {
        exact: true,
    });
    if ((await devBadge.count()) === 0) {
        throw new Error(
            `${run.store} has no "${run.admin("devStoreBadge")}" badge next to its name in the admin, so it is not a development store. This recorder installs the app, registers the store with Frak and edits its live theme: it only runs on dev stores.`
        );
    }
    const adminLang = await page.evaluate(() => document.documentElement.lang);
    if (!adminLang.toLowerCase().startsWith(run.lang)) {
        throw new Error(
            `The Shopify admin is in "${adminLang}" but --locale is ${run.lang}. Switch the staff account's language first; this recorder does not touch it.`
        );
    }
    const unverified = unverifiedAdminStrings(run.lang);
    if (unverified.length) {
        console.warn(
            `Unverified ${run.lang} Shopify strings (compare with the admin): ${unverified.join(", ")}`
        );
    }
}

type Failure = { id: string; error: unknown };

function studioFor(
    page: Page,
    run: ShopifyRun,
    markStart: () => void,
    cursorStart?: Point
) {
    return createShopifyStudio({
        page,
        size: run.size,
        lang: run.lang,
        store: run.store,
        shopifyApp: run.shopifyApp,
        t: run.t,
        admin: run.admin,
        block: run.block,
        markStart,
        cursorStart,
    });
}

/** Undoes the segments from the last to the first. The time it takes is cut from the clips. */
async function resetSegments(page: Page, run: ShopifyRun, todo: Segment[]) {
    const stuck = todo.filter((segment) => !segment.reset);
    if (stuck.length) {
        throw new Error(
            `--reset cannot undo ${stuck.map((s) => s.id).join(", ")}: undo those by hand (see the README), then run without --reset.`
        );
    }
    const studio = studioFor(page, run, () => {});
    for (const segment of [...todo].reverse()) {
        process.stdout.write(`↺ ${segment.id} … `);
        await segment.reset?.(studio);
        console.log("undone");
    }
}

/**
 * Runs the segments in order and stops at the first failure; `marks` holds the ones that passed.
 * One studio, so one mouse, serves every segment: a clip starts where the one before it ended.
 */
async function playSegments(
    page: Page,
    run: ShopifyRun,
    todo: Segment[],
    openedAt: number,
    cursorStart: Point | undefined,
    clearOldClips: () => void
): Promise<{ marks: Mark[]; failure?: Failure }> {
    const marks: Mark[] = [];
    try {
        await preflight(page, run);
        if (run.reset) await resetSegments(page, run, todo);
    } catch (error) {
        return { marks, failure: { id: "preflight", error } };
    }
    clearOldClips();
    let startedAt: number | undefined;
    const studio = studioFor(
        page,
        run,
        () => {
            startedAt = Date.now();
        },
        cursorStart
    );
    for (const segment of todo) {
        startedAt = undefined;
        process.stdout.write(`● ${segment.id} … `);
        try {
            await segment.run(studio);
        } catch (error) {
            return { marks, failure: { id: segment.id, error } };
        }
        if (startedAt === undefined) {
            const error = new Error("The segment never called markStart()");
            return { marks, failure: { id: segment.id, error } };
        }
        marks.push({
            id: segment.id,
            startSec: (startedAt - openedAt) / 1000,
            endSec: (Date.now() - openedAt) / 1000,
            cursor: studio.position(),
        });
        console.log("done");
    }
    return { marks };
}

function reportFailure(failure: Failure, base: string) {
    console.log(`FAILED, see ${base}.fail.*`);
    console.error(failure.error);
    const retry = failure.id === "preflight" ? "" : ` --from ${failure.id}`;
    console.error(
        `\nClips of the segments that passed were kept. Fix the cause, then re-run${retry || " with the same options"}.`
    );
}

/** Concatenates the latest clip of every segment, unless a segment has none yet. */
function joinClips(scenario: ShopifyScenario, clipsDir: string, base: string) {
    const clips = scenario.segments.map((s) => join(clipsDir, `${s.id}.mp4`));
    const missing = scenario.segments.filter((_, i) => !existsSync(clips[i]));
    if (missing.length) {
        console.log(
            `No ${base}.mp4 yet: no clip for ${missing.map((s) => s.id).join(", ")}`
        );
        return;
    }
    concatMp4(clips, `${base}.mp4`);
    rmSync(`${base}.mp4.txt`, { force: true });
    console.log(`${base}.mp4`);
}

/** Records `run.scenario` segment by segment, cuts one clip per segment and joins the clips. */
export async function recordShopify(run: ShopifyRun): Promise<boolean> {
    const { scenario } = run;
    const base = join(run.outDir, `${scenario.name}.${run.lang}`);
    const clipsDir = `${base}.clips`;
    const rawDir = join(run.outDir, ".raw");
    mkdirSync(clipsDir, { recursive: true });
    mkdirSync(rawDir, { recursive: true });

    const ids = scenario.segments.map((segment) => segment.id);
    const indexOf = (id: string | undefined, fallback: number) => {
        const index = id === undefined ? fallback : ids.indexOf(id);
        if (index < 0)
            throw new Error(`No segment "${id}". Segments: ${ids.join(", ")}`);
        return index;
    };
    const first = indexOf(run.from, 0);
    const last = indexOf(run.to, ids.length - 1);
    const clip = (id: string) => join(clipsDir, `${id}.mp4`);
    const todo = scenario.segments.slice(first, last + 1);
    // Install and step 1 run once per store: their clips go only once the take can start.
    const clearOldClips = () => {
        for (const { id } of todo) {
            rmSync(clip(id), { force: true });
            rmSync(cursorFile(clipsDir, id), { force: true });
        }
        rmSync(`${base}.mp4`, { force: true });
    };
    const before = ids[first - 1];
    const cursorStart =
        before === undefined ? undefined : readCursor(clipsDir, before);

    const context = await launchShopifyChrome(
        run.profile,
        run.size,
        rawDir,
        run.lang
    );
    await installCursor(context);
    const page = await context.newPage();
    const openedAt = Date.now();
    for (const other of context.pages())
        if (other !== page) await other.close();
    followNewTabs(context, page);

    const { marks, failure } = await playSegments(
        page,
        run,
        todo,
        openedAt,
        cursorStart,
        clearOldClips
    );
    if (failure) {
        const appFrame = page.frame({ name: "app-iframe" });
        await saveFailureArtifacts(
            page,
            base,
            appFrame ? { app: appFrame } : {}
        );
    }
    await context.close();
    const video = await page.video()?.path();
    if (!video) throw new Error("Playwright saved no video");
    for (const { id, startSec, endSec, cursor } of marks) {
        if (!toMp4(video, clip(id), startSec, endSec - startSec))
            throw new Error("ffmpeg is required to cut the clips");
        writeFileSync(cursorFile(clipsDir, id), JSON.stringify(cursor));
    }
    if (failure) renameSync(video, `${base}.fail.webm`);
    for (const leftover of readdirSync(rawDir)) {
        rmSync(join(rawDir, leftover), { force: true });
    }

    if (failure) {
        reportFailure(failure, base);
        return false;
    }
    joinClips(scenario, clipsDir, base);
    return true;
}
