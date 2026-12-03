import {
    expect,
    type FrameLocator,
    type Locator,
    type Page,
} from "@playwright/test";
import {
    createMouse,
    type Lang,
    type Point,
    readingTime,
    type Size,
    type Translate,
} from "../common";
import type { Admin, ShopifyApp } from "./admin";

export type ShopifyStudio = {
    page: Page;
    expect: typeof expect;
    lang: Lang;
    store: string;
    shopifyApp: ShopifyApp;
    /** The Frak app embedded in the admin (a cross-origin iframe). */
    app: FrameLocator;
    /** The theme editor's own UI, which Shopify also serves from an iframe. */
    editor: FrameLocator;
    /** The Shopify app's copy for the recorded locale, by i18n key. */
    t: Translate;
    /** Shopify's own UI text for the recorded locale. */
    admin: Admin;
    /** The name of one of the app's theme blocks. */
    block: (name: "listener" | "banner" | "referral_button") => string;
    /** Gives the viewer time; scaled by `PACE`. */
    pause: (ms: number) => Promise<void>;
    /** Pauses long enough to read `text`. */
    read: (text: string) => Promise<void>;
    point: (x: number, y: number) => Promise<void>;
    moveTo: (target: Locator) => Promise<void>;
    click: (target: Locator) => Promise<void>;
    /** A click the viewer must follow in Shopify's UI: holds on the target, clicks, then holds on the result. Not scaled by `PACE`. */
    guidedClick: (target: Locator) => Promise<void>;
    type: (target: Locator, text: string, delayMs?: number) => Promise<void>;
    /** Starts this segment's clip at this frame; everything recorded before it is cut. */
    markStart: () => void;
    /** Where the cursor is now. */
    position: () => Point;
    /** Opens the app's home page unless it is already open, and waits until it has rendered. */
    openApp: () => Promise<void>;
    waitForEditor: () => Promise<void>;
    /** Opens the theme editor on the current theme, e.g. `?context=apps` for its App embeds panel. */
    openEditor: (query?: string) => Promise<void>;
    /** Clicks the editor's Save and waits until the theme is saved. */
    saveTheme: () => Promise<void>;
    /** Dismisses the sections panel's "Restore last session?" notice, which a failed take leaves behind. */
    dismissRestoreNotice: () => Promise<void>;
    /** Saves the theme, leaves the editor through its Exit link and opens the app from the admin sidebar. */
    saveThemeAndReturn: () => Promise<void>;
};

export type Segment = {
    id: string;
    description: string;
    run: (studio: ShopifyStudio) => Promise<void>;
    /** Undoes what `run` did to the store, so `--reset` can record the segment again. Absent when the app has no undo. */
    reset?: (studio: ShopifyStudio) => Promise<void>;
};

/** An ordered list of segments, each recorded to its own clip. */
export type ShopifyScenario = {
    name: string;
    description: string;
    segments: Segment[];
};

// Mouse targets stay clear of the admin's top bar and the Sidekick bar at the bottom.
const SAFE_AREA = { safeTop: 70, safeBottom: 90 };
const LOAD_TIMEOUT_MS = 90_000;
// The guide's panels are still opening when its heading first shows, and the video lags the page.
const SETTLE_MS = 1500;
const GUIDED_HOVER_MS = 800;
const GUIDED_RESULT_MS = 1000;

export function createShopifyStudio({
    page,
    size,
    lang,
    store,
    shopifyApp,
    t,
    admin,
    block,
    markStart,
    cursorStart,
}: {
    page: Page;
    size: Size;
    lang: Lang;
    store: string;
    shopifyApp: ShopifyApp;
    t: Translate;
    admin: Admin;
    block: ShopifyStudio["block"];
    markStart: () => void;
    /** Where the cursor starts: the end of the clip before this run's first segment. */
    cursorStart?: Point;
}): ShopifyStudio {
    const { pause, wait, point, moveTo, click, type, park, position } =
        createMouse(page, size, { ...SAFE_AREA, start: cursorStart });
    const guidedClick = async (target: Locator) => {
        await moveTo(target);
        await wait(GUIDED_HOVER_MS);
        await click(target);
        await wait(GUIDED_RESULT_MS);
    };
    const app = page.frameLocator('iframe[name="app-iframe"]');
    const editor = page.frameLocator(
        'iframe[src*="online-store-web.shopifyapps.com/themes"]'
    );

    const openApp = async () => {
        const navigate = !page.url().includes(`/apps/${shopifyApp.handle}`);
        if (navigate) {
            await page.goto(
                `https://admin.shopify.com/store/${store}/apps/${shopifyApp.handle}`
            );
        }
        await expect(app.getByRole("heading", { level: 1 })).toBeVisible({
            timeout: LOAD_TIMEOUT_MS,
        });
        if (navigate) {
            await park();
            await wait(SETTLE_MS);
        }
    };

    const waitForEditor = async () => {
        await expect(
            editor.getByRole("button", { name: admin("save"), exact: true })
        ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
        await wait(1500);
    };

    const openEditor = async (query = "") => {
        await page.goto(
            `https://admin.shopify.com/store/${store}/themes/current/editor${query}`
        );
        await waitForEditor();
    };

    const saveTheme = async () => {
        const save = editor.getByRole("button", {
            name: admin("save"),
            exact: true,
        });
        await expect(save).toBeEnabled();
        await guidedClick(save);
        await expect(save).toBeDisabled({ timeout: 30_000 });
    };

    const dismissRestoreNotice = async () => {
        const dismiss = editor.getByRole("button", {
            name: admin("dismissNotification"),
        });
        const shown = await dismiss.waitFor({ timeout: 2500 }).then(
            () => true,
            () => false
        );
        if (shown) await guidedClick(dismiss);
    };

    const saveThemeAndReturn = async () => {
        await saveTheme();
        // Save turns disabled before the save has landed; leaving too early loses it.
        await wait(1200);
        await guidedClick(
            editor.getByRole("link", { name: admin("exitEditor"), exact: true })
        );
        const nav = page.getByRole("navigation").first();
        await nav.waitFor({ timeout: LOAD_TIMEOUT_MS });
        const appLink = nav.getByRole("link", {
            name: shopifyApp.name,
            exact: true,
        });
        if (!(await appLink.isVisible())) {
            await guidedClick(
                nav.getByRole("button", { name: admin("apps"), exact: true })
            );
        }
        await guidedClick(appLink);
        await openApp();
    };

    return {
        page,
        expect,
        lang,
        store,
        shopifyApp,
        app,
        editor,
        t,
        admin,
        block,
        pause,
        read: (text) => wait(readingTime(text)),
        point,
        moveTo,
        click,
        guidedClick,
        type,
        markStart,
        position,
        openApp,
        waitForEditor,
        openEditor,
        saveTheme,
        dismissRestoreNotice,
        saveThemeAndReturn,
    };
}
