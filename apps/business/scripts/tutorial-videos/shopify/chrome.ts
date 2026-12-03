import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, chromium } from "@playwright/test";
import type { Lang, Size } from "../common";

/** Holds a Shopify session, so it lives outside the repo. */
export const DEFAULT_PROFILE = join(
    homedir(),
    ".cache/frak-tutorial-videos/shopify-chrome"
);

const ADMIN_URL = "https://admin.shopify.com";

/** Shopify's login loops in a browser Playwright launched, so a human logs in once in a plain Chrome on this profile. */
export function openLoginChrome(profile: string) {
    const [command, ...args] =
        process.platform === "darwin"
            ? ["open", "-na", "Google Chrome", "--args"]
            : ["google-chrome"];
    spawn(
        command,
        [
            ...args,
            `--user-data-dir=${profile}`,
            "--no-first-run",
            "--no-default-browser-check",
            ADMIN_URL,
        ],
        { detached: true, stdio: "ignore" }
    ).unref();
}

/**
 * Headless Chrome gets Cloudflare's "Verify you are human" on admin.shopify.com, so takes open a
 * visible window. The automation flags are what the login page and Cloudflare react to.
 */
export async function launchShopifyChrome(
    profile: string,
    size: Size,
    videoDir: string,
    lang: Lang
): Promise<BrowserContext> {
    try {
        return await chromium.launchPersistentContext(profile, {
            channel: "chrome",
            headless: false,
            ignoreDefaultArgs: ["--enable-automation"],
            args: ["--disable-blink-features=AutomationControlled"],
            // The customer's language: Frak's sharing window follows it. The admin follows the staff account.
            locale: lang === "fr" ? "fr-FR" : "en-US",
            viewport: size,
            deviceScaleFactor: 1,
            recordVideo: { dir: videoDir, size },
        });
    } catch (error) {
        throw new Error(
            `Could not open Chrome on ${profile}. Close any Chrome using that profile (including the --login window) and check that Chrome is installed.`,
            { cause: error }
        );
    }
}
