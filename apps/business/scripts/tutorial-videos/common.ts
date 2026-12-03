import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { BrowserContext, Frame, Locator, Page } from "@playwright/test";

export type Size = { width: number; height: number };

export function parseSize(
    text: string,
    fail: (message: string) => never
): Size {
    const match = text.match(/^(\d+)x(\d+)$/);
    if (!match) fail(`--size takes WIDTHxHEIGHT, got "${text}"`);
    return { width: Number(match[1]), height: Number(match[2]) };
}

/** Leaves `<base>.fail.png` and `<base>.fail.aria.yml`; `frames` adds one ARIA section per named frame. */
export async function saveFailureArtifacts(
    page: Page,
    base: string,
    frames: Record<string, Frame> = {}
) {
    await page.screenshot({ path: `${base}.fail.png` }).catch(() => {});
    const aria = (frame: Frame) =>
        frame
            .locator("body")
            .ariaSnapshot()
            .catch(() => "");
    const main = await aria(page.mainFrame());
    const sections = await Promise.all(
        Object.entries(frames).map(
            async ([name, frame]) => `# ${name}\n${await aria(frame)}`
        )
    );
    writeFileSync(
        `${base}.fail.aria.yml`,
        sections.length ? [`# page\n${main}`, ...sections].join("\n") : main
    );
}
export type Lang = "fr" | "en";
export type Translate = (
    key: string,
    vars?: Record<string, string | number>
) => string;

declare global {
    interface Window {
        __tutorialCursor?: {
            move: (x: number, y: number) => void;
            press: (down: boolean) => void;
        };
    }
}

/** Reads `<localesDir>/<lang>/translation.json`; a missing key throws instead of returning the key. */
export function loadTranslations(localesDir: string, lang: string): Translate {
    const file = join(localesDir, lang, "translation.json");
    const dictionary: unknown = JSON.parse(readFileSync(file, "utf8"));
    return (key, vars = {}) => {
        let node = dictionary;
        for (const part of key.split(".")) {
            node =
                node && typeof node === "object"
                    ? (node as Record<string, unknown>)[part]
                    : undefined;
        }
        if (typeof node !== "string") {
            throw new Error(`No "${key}" in ${file}`);
        }
        return node.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) =>
            name in vars ? `${vars[name]}` : match
        );
    };
}

export const escapeRegExp = (text: string) =>
    text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a translated string whose `{{vars}}` are numbers, each captured under its own name. */
export function translatedPattern(
    t: Translate,
    key: string,
    vars: Record<string, number | undefined>
): RegExp {
    const marker = (name: string) => `\u0001${name}\u0002`;
    let source = escapeRegExp(
        t(
            key,
            Object.fromEntries(
                Object.entries(vars).map(([name, value]) => [
                    name,
                    value ?? marker(name),
                ])
            )
        )
    );
    for (const [name, value] of Object.entries(vars)) {
        if (value === undefined)
            source = source.replace(marker(name), `(?<${name}>\\d+)`);
    }
    return new RegExp(`^${source}$`);
}

export const readingTime = (text: string) =>
    Math.min(5000, Math.max(2000, 800 + text.length * 20));

/** Scales every scenario pause; reading time and settle waits stay raw. */
export const PACE = 0.5;

// Runs in the top frame of every page. The cross-origin iframes of Shopify's admin swallow
// mouse events, so the position comes from Node instead of from mousemove listeners.
function installCursorOverlay(css: string) {
    if (window.top !== window) return;
    const KEY = "__tutorial-cursor";
    addEventListener("DOMContentLoaded", () => {
        if (css) {
            const style = document.createElement("style");
            style.textContent = css;
            document.head.append(style);
        }
        // A manual popover joins the top layer, above any z-index and the page's own popovers
        // (Frak's wallet iframe is one); the inline styles undo the popover and theme defaults.
        const overlay = { display: "block", inset: "auto", padding: "0" };
        const lift = (el: HTMLElement) => {
            el.popover = "manual";
            document.documentElement.append(el);
            el.showPopover();
        };
        const cursor = document.createElement("div");
        cursor.id = KEY;
        Object.assign(cursor.style, {
            ...overlay,
            position: "fixed",
            zIndex: "2147483647",
            pointerEvents: "none",
            width: "22px",
            height: "22px",
            margin: "-11px 0 0 -11px",
            borderRadius: "50%",
            background: "rgba(20, 20, 20, .35)",
            border: "2px solid #fff",
            boxShadow: "0 1px 6px rgba(0, 0, 0, .35)",
            transition: "transform .12s, background .12s",
            left: "-40px",
            top: "-40px",
        });
        lift(cursor);
        const coveredBy = new WeakSet<Element>();
        const stayOnTop = () => {
            for (const el of document.querySelectorAll(
                ":modal, :popover-open"
            )) {
                if (el === cursor || coveredBy.has(el)) continue;
                coveredBy.add(el);
                cursor.hidePopover();
                cursor.showPopover();
            }
        };
        // `toggle` does not bubble, so it is caught on its way down.
        document.addEventListener("toggle", stayOnTop, true);
        let at: { x: number; y: number } | null = null;
        const place = (x: number, y: number) => {
            stayOnTop();
            at = { x, y };
            cursor.style.left = `${x}px`;
            cursor.style.top = `${y}px`;
            sessionStorage.setItem(KEY, JSON.stringify(at));
        };
        const saved = sessionStorage.getItem(KEY);
        if (saved) {
            const last = JSON.parse(saved);
            place(last.x, last.y);
        }
        window.__tutorialCursor = {
            move: place,
            press: (down) => {
                cursor.style.transform = down ? "scale(.7)" : "";
                cursor.style.background = down
                    ? "rgba(0, 80, 255, .55)"
                    : "rgba(20, 20, 20, .35)";
                if (!down || !at) return;
                // The press lasts ~2 video frames, so a ring that outlives it shows where the click landed.
                const ring = document.createElement("div");
                Object.assign(ring.style, {
                    ...overlay,
                    background: "transparent",
                    position: "fixed",
                    zIndex: "2147483646",
                    pointerEvents: "none",
                    width: "44px",
                    height: "44px",
                    margin: "-22px 0 0 -22px",
                    borderRadius: "50%",
                    border: "3px solid rgba(0, 80, 255, .7)",
                    left: `${at.x}px`,
                    top: `${at.y}px`,
                });
                lift(ring);
                ring.animate(
                    [
                        { transform: "scale(.3)", opacity: 1 },
                        { transform: "scale(1.6)", opacity: 0 },
                    ],
                    { duration: 500, easing: "ease-out" }
                ).finished.then(() => ring.remove());
            },
        };
    });
}

/** Draws the cursor in every page of the context; `css` is extra page CSS for the app being recorded. */
export function installCursor(context: BrowserContext, css = "") {
    return context.addInitScript(installCursorOverlay, css);
}

export type Point = { x: number; y: number };

/** Center and width of the text `el` renders (shadow DOM and slots included), relative to its own box; null without text. */
function renderedText(el: Element) {
    const rects: DOMRect[] = [];
    const visit = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            if (!node.textContent?.trim()) return;
            const range = document.createRange();
            range.selectNodeContents(node);
            rects.push(...range.getClientRects());
        } else if (node instanceof HTMLSlotElement) {
            node.assignedNodes({ flatten: true }).forEach(visit);
        } else if (node instanceof Element && node.shadowRoot) {
            node.shadowRoot.childNodes.forEach(visit);
        } else {
            node.childNodes.forEach(visit);
        }
    };
    visit(el);
    const shown = rects.filter((r) => r.width > 2 && r.height > 2);
    if (!shown.length) return null;
    const left = Math.min(...shown.map((r) => r.left));
    const right = Math.max(...shown.map((r) => r.right));
    const top = Math.min(...shown.map((r) => r.top));
    const bottom = Math.max(...shown.map((r) => r.bottom));
    const own = el.getBoundingClientRect();
    return {
        x: (left + right) / 2 - own.left,
        y: (top + bottom) / 2 - own.top,
        width: right - left,
    };
}

/** Mouse helpers that move the real mouse and the drawn cursor in lockstep, so recordings show both. `start` is where the cursor begins (default: lower right). */
export function createMouse(
    page: Page,
    size: Size,
    {
        safeTop = 0,
        safeBottom = 0,
        start = { x: size.width * 0.7, y: size.height * 0.75 },
    }: { safeTop?: number; safeBottom?: number; start?: Point } = {}
) {
    let at: Point = start;
    const wait = (ms: number) => page.waitForTimeout(ms);
    const pause = (ms: number) => wait(ms * PACE);
    // A navigation can destroy the page context mid-call; the next move redraws the cursor.
    const draw = (run: () => void) => page.evaluate(run).catch(() => {});

    const show = ({ x, y }: Point) =>
        page.evaluate(
            ([px, py]) => window.__tutorialCursor?.move(px, py),
            [x, y]
        );

    const point = async (x: number, y: number) => {
        const from = at;
        const distance = Math.hypot(x - from.x, y - from.y);
        const steps = Math.round(
            Math.min(45, Math.max(12, distance / 16)) * PACE
        );
        for (let step = 1; step <= steps; step++) {
            const k = step / steps;
            const eased = k * k * (3 - 2 * k);
            const next = {
                x: from.x + (x - from.x) * eased,
                y: from.y + (y - from.y) * eased,
            };
            await page.mouse.move(next.x, next.y);
            await show(next).catch(() => {});
            await pause(12);
        }
        at = { x, y };
    };

    const moveTo = async (target: Locator) => {
        await target.waitFor();
        let box = await target.boundingBox();
        if (
            !box ||
            box.y < safeTop ||
            box.y + box.height > size.height - safeBottom
        ) {
            await target.evaluate((el) =>
                el.scrollIntoView({ block: "center", behavior: "smooth" })
            );
            await wait(550);
            box = await target.boundingBox();
        }
        if (!box) throw new Error(`${target} has no box to point at`);
        // A person clicks a full-width link on its words, not in the empty space beside them.
        const text = await target.evaluate(renderedText).catch(() => null);
        if (text && text.width < box.width * 0.6) {
            await point(box.x + text.x, box.y + text.y);
        } else {
            await point(box.x + box.width / 2, box.y + box.height / 2);
        }
        await pause(150);
    };

    const click = async (target: Locator) => {
        await moveTo(target);
        await page.mouse.down();
        await draw(() => window.__tutorialCursor?.press(true));
        await pause(80);
        await page.mouse.up();
        await draw(() => window.__tutorialCursor?.press(false));
    };

    const type = async (target: Locator, text: string, delayMs = 45) => {
        await click(target);
        await target.fill("");
        await target.pressSequentially(text, { delay: delayMs });
    };

    return {
        pause,
        wait,
        point,
        moveTo,
        click,
        type,
        /** Draws the cursor where the mouse is, e.g. on a freshly loaded page. */
        park: () => show(at),
        position: () => at,
    };
}

/** True when ffmpeg is on the PATH. */
export function hasFfmpeg(): boolean {
    return !spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).error;
}

function runFfmpeg(args: string[], what: string): boolean {
    const { error, status } = spawnSync(
        "ffmpeg",
        ["-y", "-loglevel", "error", ...args],
        { stdio: "inherit" }
    );
    if (error) return false;
    if (status !== 0) throw new Error(`ffmpeg exited ${status} on ${what}`);
    return true;
}

/** H.264 MP4 of `input` from `startSec` (for `durationSec` when given); false when ffmpeg is missing. */
export function toMp4(
    input: string,
    output: string,
    startSec: number,
    durationSec?: number
): boolean {
    return runFfmpeg(
        [
            ...["-ss", startSec.toFixed(2), "-i", input],
            ...(durationSec === undefined
                ? []
                : ["-t", durationSec.toFixed(2)]),
            ...["-c:v", "libx264", "-preset", "slow", "-crf", "20"],
            ...["-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"],
            output,
        ],
        input
    );
}

/** Joins MP4 files that `toMp4` encoded, without re-encoding them. */
export function concatMp4(clips: string[], output: string) {
    const list = `${output}.txt`;
    writeFileSync(
        list,
        clips
            .map((clip) => `file '${clip.replaceAll("'", "'\\''")}'`)
            .join("\n")
    );
    const done = runFfmpeg(
        [
            ...["-f", "concat", "-safe", "0", "-i", list],
            ...["-c", "copy", "-movflags", "+faststart", output],
        ],
        list
    );
    if (!done) throw new Error("ffmpeg is required to join the clips");
}
