import { readFileSync } from "node:fs";
import process from "node:process";
import { expect, type Page, test } from "@playwright/test";
import { inspectStop } from "./contrast";
import {
    type Finding,
    findingKey,
    findingKinds,
    parseFindingKey,
} from "./findings";
import {
    readClipping,
    readFocus,
    readOverflow,
    readOverlay,
    readPointerRing,
    readRenderPhase,
} from "./inPage";
import { knownFindings } from "./known-findings";

const NARROW = { width: 320, height: 900 };
const MAX_TAB_STOPS = 300;
const FOCUSABLE = [
    "button:enabled",
    "input:enabled",
    "select:enabled",
    "textarea:enabled",
    "a[href]",
    "[tabindex]",
]
    .map((sel) => `${sel}:not([tabindex="-1"])`)
    .join(",");
// Browsers show focus on a clicked text field by design: it is where typing goes.
const TEXT_ENTRY =
    'input:not([type="checkbox"], [type="radio"]), textarea, [contenteditable]';
const DIALOG = '[role="dialog"], [role="alertdialog"]';
const POPUP = `${DIALOG}, [role="listbox"]`;
// The play function has finished once the render leaves these.
const SETTLED = [
    "played",
    "afterEach",
    "completing",
    "completed",
    "finished",
    "errored",
    "aborted",
];
// Charts ignore `prefers-reduced-motion`; the longest enter animation is a
// ~1.1s tween plus under half a second of stagger.
const CHART_SETTLE_MS = 2_000;
const CLOCK_START = new Date("2026-01-01T00:00:00Z");
const CHECK_STYLE = [
    // The 16px gutter narrows the root instead, so overflow shows as its scroll width.
    "body,#storybook-root{padding:0!important}",
    // A flex row keeps an unbreakable string's item wide, as in a layout.
    "#storybook-root{display:flex!important;min-width:0!important;max-width:calc(100% - 32px)!important}",
    // A transition would leave a focus ring or an overlay mid-animation.
    "*,*::before,*::after{transition:none!important;animation:none!important}",
].join("");

type Story = { id: string; title: string; name: string };

const index: { entries: Record<string, Story & { type: string }> } = JSON.parse(
    readFileSync(
        new URL("../storybook-static/index.json", import.meta.url),
        "utf8"
    )
);
const stories = Object.values(index.entries).filter((e) => e.type === "story");

function trackErrors(page: Page) {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
        if (message.type() === "error")
            errors.push(`console.error: ${message.text()}`);
    });
    return errors;
}

/** Opens the story and returns once it has rendered and its play function has finished. */
async function openStory(page: Page, story: Story, { fakeClock = false } = {}) {
    await page.addInitScript((css) => {
        document.addEventListener("DOMContentLoaded", () => {
            const style = document.createElement("style");
            style.textContent = css;
            document.head.append(style);
        });
    }, CHECK_STYLE);
    if (fakeClock) {
        // Paused before navigation, so no tween advances until the test says so.
        await page.clock.install({ time: CLOCK_START });
        await page.clock.pauseAt(new Date(CLOCK_START.getTime() + 1_000));
    }
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
    const isChart = story.title.startsWith("Charts/");
    // React throttles revealing lazy content, and a chart debounces measuring its
    // parent, both on timers: step the paused clock until the chart has drawn.
    const settled = async () => {
        if (fakeClock) await page.clock.runFor(100);
        const phase = await page.evaluate(readRenderPhase);
        const drawn =
            !isChart || (await page.locator("#storybook-root svg").count()) > 0;
        return drawn && phase !== undefined && SETTLED.includes(phase);
    };
    await expect.poll(settled, { timeout: 20_000 }).toBe(true);
    // Overflow and focus geometry depend on Inter's metrics, so wait for it.
    await page.evaluate(() => document.fonts.load("16px Inter", "A"));
    await page.evaluate(() => document.fonts.ready);
    expect(
        await page.evaluate(() =>
            [...document.fonts].some(
                (face) =>
                    face.family.replaceAll('"', "") === "Inter" &&
                    face.status === "loaded"
            )
        ),
        "Inter did not load"
    ).toBe(true);
    return page.locator("#storybook-root");
}

/** A story whose play function threw is a failed render, with Storybook's message. */
async function renderFailure(page: Page) {
    if ((await page.evaluate(readRenderPhase)) !== "errored") return [];
    const message = await page
        .locator("#error-message")
        .first()
        .textContent()
        .catch(() => null);
    return [`story errored: ${message?.trim() ?? "no message"}`];
}

/** Tabs from before the story until focus leaves it, inspecting each stop. */
async function tabThrough(page: Page) {
    await page.evaluate(() => {
        const start = document.createElement("div");
        start.tabIndex = -1;
        document.body.prepend(start);
        start.focus();
    });
    const found: string[] = [];
    let stops = 0;
    for (; stops < MAX_TAB_STOPS; stops++) {
        await page.keyboard.press("Tab");
        const facts = await page.evaluate(readFocus);
        if (facts === "left") break;
        if (facts === "repeat") continue;
        const problem = inspectStop(facts);
        if (problem) found.push(`${facts.who}: ${problem}`);
    }
    return { stops, found };
}

/** ARIA requires a dialog to have a name, and Radix Dialog 1.3 does not warn when `Title` is missing. */
async function checkOverlayName(page: Page) {
    const unnamed = await page.locator(DIALOG).evaluateAll(
        (dialogs) =>
            dialogs.filter((dialog) => {
                if (dialog.getAttribute("aria-label")?.trim()) return false;
                const ids =
                    dialog.getAttribute("aria-labelledby")?.split(/\s+/) ?? [];
                return !ids.some((id) => {
                    const label = document.getElementById(id);
                    return (
                        label?.getAttribute("aria-label")?.trim() ||
                        label?.textContent?.trim()
                    );
                });
            }).length
    );
    return unnamed > 0 ? ["open dialog has no accessible name"] : [];
}

/** Measures the overlay the play function opened, then closes it with Escape. */
async function checkOpenOverlay(page: Page) {
    const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
    if ((await dialog.count()) === 0) return [];
    const found: string[] = [];
    await expect(dialog, "overlay is not visible").toBeVisible();
    found.push(...(await dialog.evaluate(readOverlay)));
    // Held as a handle: the trigger stops matching once the overlay closes.
    const opener = page.locator(
        '[aria-haspopup="dialog"][aria-expanded="true"]'
    );
    const trigger =
        (await opener.count()) > 0 ? await opener.elementHandle() : null;
    await page.keyboard.press("Escape");
    const closed = await expect(dialog)
        .toHaveCount(0)
        .then(
            () => true,
            () => false
        );
    if (!closed) return [...found, "did not close on Escape"];
    if (trigger) {
        const returned = await expect
            .poll(
                () => trigger.evaluate((el) => el === document.activeElement),
                { timeout: 1_000 }
            )
            .toBe(true)
            .then(
                () => true,
                () => false
            );
        if (!returned)
            found.push("focus did not return to its trigger on close");
    }
    return found;
}

/** Tabs through the story, after pressing every focusable once so a press that focuses nothing cannot hide a ring. */
async function checkFocus(
    page: Page,
    root: ReturnType<Page["locator"]>,
    browserName: string
) {
    // Tab skips links in WebKit on macOS, whatever the keyboard navigation setting.
    const tabbable =
        browserName === "webkit"
            ? FOCUSABLE.replace('a[href]:not([tabindex="-1"]),', "")
            : FOCUSABLE;
    const focusables = await root.evaluate(
        (el, focusable) =>
            [...el.querySelectorAll(focusable)].filter((n) =>
                n.checkVisibility()
            ).length,
        tabbable
    );
    // WebKit focuses nothing on a right-click, which leaves Radix's radio group
    // treating the next Tab as a click; a left-click then Tab works in Safari.
    if (browserName !== "webkit")
        for (const target of await root.locator(FOCUSABLE).all())
            if (await target.isVisible())
                await target.click({ button: "right", force: true });
    const { stops, found } = await tabThrough(page);
    expect(stops, "tab order never left the story").toBeLessThan(MAX_TAB_STOPS);
    if (focusables > 0)
        expect(
            stops,
            `${focusables} focusable elements but Tab reached none`
        ).toBeGreaterThan(0);
    return found;
}

/** Presses every focusable with the pointer: a ring left behind by a click is a defect. */
async function checkPointer(page: Page, root: ReturnType<Page["locator"]>) {
    const targets = root.locator(FOCUSABLE);
    const count = await targets.count();
    const found: string[] = [];
    for (let i = 0; i < count; i++) {
        const target = await targets.nth(i).elementHandle();
        if (
            !target ||
            (await target.evaluate(
                (el, textEntry) =>
                    !el.checkVisibility() || el.matches(textEntry),
                TEXT_ENTRY
            ))
        )
            continue;
        await target.scrollIntoViewIfNeeded();
        const box = await target.boundingBox();
        if (!box) continue;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        const ring = await target.evaluate(readPointerRing);
        if (ring) found.push(ring);
        const popup = page.locator(POPUP);
        if ((await popup.count()) > 0) {
            await page.keyboard.press("Escape");
            await expect(popup).toHaveCount(0);
        }
    }
    return found;
}

/** Fails on a finding not in `known-findings.ts`, and on a listed one that is gone. */
function expectFindings(id: string, found: Finding[]) {
    const byKey = new Map<string, string[]>();
    for (const { kind, detail } of found)
        byKey.set(findingKey(kind, id), [
            ...(byKey.get(findingKey(kind, id)) ?? []),
            detail,
        ]);
    const unexpected = [...byKey]
        .filter(([key]) => !(key in knownFindings))
        .map(([key, details]) => `${key} -> ${details.join("; ")}`);
    const fixed = Object.keys(knownFindings).filter(
        (key) => parseFindingKey(key).storyId === id && !byKey.has(key)
    );
    expect.soft(unexpected, `problems in story "${id}"`).toEqual([]);
    expect
        .soft(
            fixed,
            "known findings that no longer occur: delete them from known-findings.ts"
        )
        .toEqual([]);
}

test("every known finding names a story and a checked kind", () => {
    const ids = new Set(stories.map((s) => s.id));
    const orphans = Object.keys(knownFindings).filter((key) => {
        const { kind, storyId } = parseFindingKey(key);
        return !kind || !ids.has(storyId);
    });
    expect(
        orphans,
        `keys must be <${findingKinds.join("|")}>:<story id from index.json>`
    ).toEqual([]);
});

for (const story of stories) {
    test(story.id, async ({ page, browserName }) => {
        const errors = trackErrors(page);
        await page.setViewportSize(NARROW);
        const root = await openStory(page, story);
        expect(
            await root.evaluate((el) => el.childElementCount),
            "the story rendered nothing"
        ).toBeGreaterThan(0);
        const found: Finding[] = [];
        const add = (kind: Finding["kind"], details: string[]) =>
            found.push(...details.map((detail) => ({ kind, detail })));

        const overflow = await page.evaluate(readOverflow);
        add("overflow", overflow ? [overflow] : []);
        const clipped = await page.evaluate(readClipping);
        add("clip", clipped ? [clipped] : []);
        add("name", await checkOverlayName(page));
        add("overlay", await checkOpenOverlay(page));
        add("focus", await checkFocus(page, root, browserName));
        add("pointer", await checkPointer(page, root));

        expect.soft(await renderFailure(page), "render failed").toEqual([]);
        expect.soft(errors, "page or console errors").toEqual([]);
        expectFindings(story.id, found);
    });
}

// Baselines are machine-specific, so the tests exist only when asked for.
if (process.env.COMPONENT_CHECKS_SNAPSHOTS)
    for (const story of stories) {
        test(`${story.id} matches its screenshot`, async ({ page }) => {
            const isChart = story.title.startsWith("Charts/");
            const root = await openStory(page, story, { fakeClock: isChart });
            if (isChart) {
                await page.clock.runFor(CHART_SETTLE_MS);
                // Repaint from scratch: raster tiles kept from the enter animation vary run to run.
                await root.evaluate((el: HTMLElement) => {
                    el.style.display = "none";
                    void el.offsetHeight;
                    el.style.display = "";
                });
            }
            await expect(root).toHaveScreenshot(`${story.id}.png`, {
                animations: "disabled",
            });
        });
    }
