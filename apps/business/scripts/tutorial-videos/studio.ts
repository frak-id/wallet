import { renameSync } from "node:fs";
import {
    type Browser,
    type BrowserContext,
    expect,
    type Locator,
    type Page,
} from "@playwright/test";
import {
    createMouse,
    installCursor,
    type Lang,
    readingTime,
    type Size,
    saveFailureArtifacts,
    type Translate,
    translatedPattern,
} from "./common";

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

const HIDE_DEVTOOLS_CSS = `.tsqd-parent-container, button[aria-label="Open TanStack Devtools"] { display: none !important; }`;

function dismissAnnouncement() {
    localStorage.setItem(
        "business_welcomePopup_v1",
        JSON.stringify({ state: { hasSeenWelcome: true }, version: 0 })
    );
}

// Mouse targets stay clear of the wizard's sticky header and footer, which a raw click would hit instead.
const SAFE_AREA = { safeTop: 90, safeBottom: 130 };

function createStudio(
    page: Page,
    size: Size,
    lang: Lang,
    t: Translate,
    markStart: () => void
): Studio {
    const { pause, wait, point, moveTo, click, type, park } = createMouse(
        page,
        size,
        SAFE_AREA
    );

    const card = page.locator(".driver-popover");
    const progress = card.locator(".driver-popover-progress-text");
    const progressPattern = translatedPattern(t, "onboarding.progress", {
        current: undefined,
        total: undefined,
    });

    const readTour = async () => {
        await expect(card).toBeVisible();
        for (let read = 0; read < 30; read++) {
            const { current, total } =
                (await progress.textContent())?.match(progressPattern)
                    ?.groups ?? {};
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
        await park();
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
    await installCursor(
        context,
        `${HIDE_DEVTOOLS_CSS}\na[title="${demoBadgeTitle}"] { display: none !important; }`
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
        await saveFailureArtifacts(page, outBase);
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
