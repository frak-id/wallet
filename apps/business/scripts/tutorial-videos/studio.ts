import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
    type Browser,
    type BrowserContext,
    expect,
    type Locator,
    type Page,
} from "@playwright/test";

export type Size = { width: number; height: number };
export type Lang = "fr" | "en";
export type Translate = (
    key: string,
    vars?: Record<string, string | number>
) => string;

export type Studio = {
    page: Page;
    expect: typeof expect;
    lang: Lang;
    /** The app's own copy for the recorded locale, by i18n key. */
    t: Translate;
    pause: (ms: number) => Promise<void>;
    /** Glides the drawn cursor to a viewport point. */
    point: (x: number, y: number) => Promise<void>;
    moveTo: (target: Locator) => Promise<void>;
    click: (target: Locator) => Promise<void>;
    /** Clicks the field, clears it, then types so the viewer sees the value appear. */
    type: (target: Locator, text: string, delayMs?: number) => Promise<void>;
    /** Logs in through demo mode, lands on the dashboard and starts the final cut there. */
    openDashboard: () => Promise<void>;
    /** Starts the final cut at this frame; everything recorded before it is trimmed. */
    markStart: () => void;
    /** Reads every card of the open driver.js tour, clicking "Next" through to the end. */
    readTour: () => Promise<void>;
    /** Opens the page's "Help" tour and reads it. */
    openHelp: () => Promise<void>;
};

export type Scenario = {
    name: string;
    description: string;
    /** Keeps the "new dashboard" announcement, which is dismissed otherwise. */
    showAnnouncement?: boolean;
    run: (studio: Studio) => Promise<void>;
};

export type Take = { video: string; trimStartSec: number };

const OVERLAY_CSS = `
.tsqd-parent-container, button[aria-label="Open TanStack Devtools"] { display: none !important; }
#__tutorial-cursor { position: fixed; z-index: 2147483647; pointer-events: none; width: 22px; height: 22px;
    margin: -11px 0 0 -11px; border-radius: 50%; background: rgba(20, 20, 20, .35); border: 2px solid #fff;
    box-shadow: 0 1px 6px rgba(0, 0, 0, .35); transition: transform .12s; left: -40px; top: -40px; }
#__tutorial-cursor.down { transform: scale(.7); background: rgba(0, 80, 255, .55); }
.__tutorial-click { position: fixed; z-index: 2147483646; pointer-events: none; width: 44px; height: 44px;
    margin: -22px 0 0 -22px; border-radius: 50%; border: 3px solid rgba(0, 80, 255, .7);
    animation: __tutorial-click .5s ease-out forwards; }
@keyframes __tutorial-click { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }`;

// Headless video has no cursor, so the page draws one that follows the mouse events Playwright sends.
function installOverlay(css: string) {
    addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = css;
        document.head.append(style);
        const cursor = document.createElement("div");
        cursor.id = "__tutorial-cursor";
        document.body.append(cursor);
        const follow = (e: MouseEvent) => {
            cursor.style.left = `${e.clientX}px`;
            cursor.style.top = `${e.clientY}px`;
        };
        addEventListener("mousemove", follow, true);
        // The press lasts ~2 video frames, so a ring that outlives it shows where the click landed.
        addEventListener(
            "mousedown",
            (e: MouseEvent) => {
                cursor.classList.add("down");
                const ring = document.createElement("div");
                ring.className = "__tutorial-click";
                ring.style.left = `${e.clientX}px`;
                ring.style.top = `${e.clientY}px`;
                ring.addEventListener("animationend", () => ring.remove());
                document.body.append(ring);
            },
            true
        );
        addEventListener(
            "mouseup",
            () => cursor.classList.remove("down"),
            true
        );
    });
}

function dismissAnnouncement() {
    localStorage.setItem(
        "business_welcomePopup_v1",
        JSON.stringify({ state: { hasSeenWelcome: true }, version: 0 })
    );
}

export function loadTranslations(appDir: string, lang: string): Translate {
    const file = join(appDir, "src/i18n/locales", lang, "translation.json");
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

const escapeRegExp = (text: string) =>
    text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const readingTime = (text: string) =>
    Math.min(5000, Math.max(2000, 800 + text.length * 20));

// Scales every scenario pause; tour cards keep their own readingTime.
const PACE = 0.5;

// Mouse targets stay clear of the wizard's sticky header and footer, which a raw click would hit instead.
const SAFE_TOP = 90;
const SAFE_BOTTOM_MARGIN = 130;

function createStudio(
    page: Page,
    size: Size,
    lang: Lang,
    t: Translate,
    markStart: () => void
): Studio {
    const wait = (ms: number) => page.waitForTimeout(ms);
    const pause = (ms: number) => wait(ms * PACE);
    let cursor = { x: size.width * 0.7, y: size.height * 0.75 };

    const point = async (x: number, y: number) => {
        const distance = Math.hypot(x - cursor.x, y - cursor.y);
        const steps = Math.round(Math.min(35, Math.max(10, distance / 30)));
        await page.mouse.move(x, y, { steps });
        cursor = { x, y };
    };

    const moveTo = async (target: Locator) => {
        await target.waitFor();
        let box = await target.boundingBox();
        if (
            !box ||
            box.y < SAFE_TOP ||
            box.y + box.height > size.height - SAFE_BOTTOM_MARGIN
        ) {
            await target.evaluate((el) =>
                el.scrollIntoView({ block: "center", behavior: "smooth" })
            );
            await wait(550);
            box = await target.boundingBox();
        }
        if (!box) throw new Error(`${target} has no box to point at`);
        await point(box.x + box.width / 2, box.y + box.height / 2);
        await pause(150);
    };

    const click = async (target: Locator) => {
        await moveTo(target);
        await page.mouse.down();
        await pause(80);
        await page.mouse.up();
    };

    const type = async (target: Locator, text: string, delayMs = 45) => {
        await click(target);
        await target.fill("");
        await target.pressSequentially(text, { delay: delayMs });
    };

    const card = page.locator(".driver-popover");
    const progress = card.locator(".driver-popover-progress-text");
    const progressPattern = new RegExp(
        `^${escapeRegExp(t("onboarding.progress", { current: "\u0001", total: "\u0002" }))}$`
            .replace("\u0001", "(\\d+)")
            .replace("\u0002", "(\\d+)")
    );

    const readTour = async () => {
        await expect(card).toBeVisible();
        for (let read = 0; read < 30; read++) {
            const [, current, total] =
                (await progress.textContent())?.match(progressPattern) ?? [];
            await wait(readingTime((await card.textContent()) ?? ""));
            await click(card.locator(".driver-popover-next-btn"));
            if (!current || current === total) break;
            await expect(progress).toHaveText(
                t("onboarding.progress", {
                    current: Number(current) + 1,
                    total,
                })
            );
        }
        await expect(card).toBeHidden();
        await pause(400);
    };

    const openHelp = async () => {
        await click(
            page.getByRole("button", {
                name: t("onboarding.pageTour.button"),
                exact: true,
            })
        );
        await readTour();
    };

    const openDashboard = async () => {
        await page.goto("/demo");
        await page.waitForURL(/\/m\/[^/]+\/dashboard$/);
        // The announcement hides the page from the accessibility tree while it is open.
        await page
            .getByRole("heading", { level: 1, includeHidden: true })
            .waitFor();
        markStart();
        await page.mouse.move(cursor.x, cursor.y);
    };

    return {
        page,
        expect,
        lang,
        t,
        pause,
        point,
        moveTo,
        click,
        type,
        openDashboard,
        markStart,
        readTour,
        openHelp,
    };
}

async function keepOnOrigin(context: BrowserContext, baseUrl: string) {
    // Demo mode still calls the backend, the wallet listener and the chain for a few things; none of it may leave the machine.
    const origin = new URL(baseUrl).origin;
    await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin
            ? route.fallback()
            : route.abort("blockedbyclient")
    );
}

/** Records one scenario. On failure, leaves `<outBase>.fail.{png,aria.yml,webm}` and rethrows. */
export async function record({
    browser,
    baseUrl,
    size,
    lang,
    locale,
    t,
    scenario,
    rawDir,
    outBase,
}: {
    browser: Browser;
    baseUrl: string;
    size: Size;
    lang: Lang;
    locale: string;
    t: Translate;
    scenario: Scenario;
    rawDir: string;
    outBase: string;
}): Promise<Take> {
    const context = await browser.newContext({
        viewport: size,
        deviceScaleFactor: 1,
        baseURL: baseUrl,
        locale,
        recordVideo: { dir: rawDir, size },
    });
    await keepOnOrigin(context, baseUrl);
    if (!scenario.showAnnouncement)
        await context.addInitScript(dismissAnnouncement);
    const demoBadgeTitle = t("shell.header.demoBadgeTitle").replaceAll(
        '"',
        '\\"'
    );
    await context.addInitScript(
        installOverlay,
        `${OVERLAY_CSS}\na[title="${demoBadgeTitle}"] { display: none !important; }`
    );

    const page = await context.newPage();
    const openedAt = Date.now();
    let startedAt = openedAt;
    const studio = createStudio(page, size, lang, t, () => {
        startedAt = Date.now();
    });

    let failure: unknown;
    try {
        await scenario.run(studio);
    } catch (error) {
        failure = error;
        await page.screenshot({ path: `${outBase}.fail.png` }).catch(() => {});
        const aria = await page
            .locator("body")
            .ariaSnapshot()
            .catch(() => "");
        writeFileSync(`${outBase}.fail.aria.yml`, aria);
    }
    await context.close();
    const video = await page.video()?.path();
    if (!video) throw new Error("Playwright saved no video");
    if (failure) {
        renameSync(video, `${outBase}.fail.webm`);
        throw failure;
    }
    return { video, trimStartSec: Math.max(0, (startedAt - openedAt) / 1000) };
}
