import { compactUuid } from "@frak-labs/core-sdk/identity";
import goldenProofs from "@frak-labs/core-sdk/identity/fixtures" with {
    type: "json",
};
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import {
    CLIENT_ID,
    MERCHANT_ID,
    mockNoReward,
    mockPlanFloorReward,
    mockPlanReward,
    PLAN_FLOOR_EUR,
    PLAN_REWARD_EUR,
    REFERRER_REWARD_EUR,
} from "../mocks/api";
import { RETURN_SCHEME, recordHostResults } from "../mocks/nativeHost";

/**
 * Visual checks for the standalone `/install` page.
 *
 * This is where the native SDK hands over the install code: the sheet loads it
 * in the same web view as `/sharing`, and the code comes back over the return
 * channel as `action=code`. A logged-out web visitor gets the same screen.
 */

declare global {
    interface Window {
        /** When the page's own clipboard write happened, in epoch ms. */
        __writeAt?: number;
    }
}

const VIEWPORTS = {
    iphone: { width: 390, height: 844 },
    /** The tablet case: a host sheet is full-bleed at every width. */
    ipad: { width: 768, height: 1024 },
} as const;

const INSTALL_CODE = "LOLA10";

/** Mirrors the `/install` URL the SDK builds after an install tap. */
function installUrl(overrides: Record<string, string | undefined> = {}) {
    const params = new URLSearchParams({
        m: MERCHANT_ID,
        a: CLIENT_ID,
        embed: "native",
        returnScheme: RETURN_SCHEME,
        sid: "s1",
    });
    for (const [key, value] of Object.entries(overrides)) {
        if (value === undefined) params.delete(key);
        else params.set(key, value);
    }
    return `/install?${params}`;
}
/** The page mints a code from the credential the host forwarded. */
async function mockInstallCode(page: Page, code: string | null = INSTALL_CODE) {
    await page.route("**/*/user/identity/install-code/generate", (route) =>
        route.fulfill({
            // A refused credential is terminal and renders the store link; a
            // 5xx would retry instead.
            status: code ? 200 : 403,
            contentType: "application/json",
            body: JSON.stringify(
                code
                    ? {
                          code,
                          expiresAt: new Date(
                              Date.now() + 72 * 3_600_000
                          ).toISOString(),
                      }
                    : { error: "no credential" }
            ),
        })
    );
}

// `getSafeSession()?.token` is what routes a web visit to the processing
// screen; the install-code screen is the logged-out branch.
async function openLoggedOut(page: Page, url: string, injectAuthState: Inject) {
    await injectAuthState({ authenticated: false });
    await page.goto(url, { waitUntil: "commit" });
}

type Inject = (options?: { authenticated?: boolean }) => Promise<void>;

async function settle(page: Page) {
    await page.getByText(INSTALL_CODE).waitFor({ state: "visible" });
    await page.evaluate(() => document.fonts.ready);
}

async function shoot(page: Page, name: string) {
    await expect(page).toHaveScreenshot(name, { animations: "disabled" });
}

test.describe("Install page — native sheet", () => {
    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
        test(`renders chromeless at ${name}`, async ({
            page,
            injectAuthState,
        }) => {
            await page.setViewportSize(viewport);
            await mockInstallCode(page);
            await openLoggedOut(page, installUrl(), injectAuthState);
            await settle(page);

            await shoot(page, `install-native-${name}.png`);
        });
    }

    test("fills the viewport with no card treatment", async ({
        page,
        injectAuthState,
    }) => {
        await page.setViewportSize(VIEWPORTS.ipad);
        await mockInstallCode(page);
        await openLoggedOut(page, installUrl(), injectAuthState);
        await settle(page);

        // The regression this page shipped with: `body` centres its children at
        // tablet widths, leaving a host's full-bleed sheet showing its scrim
        // down both edges.
        const width = await page
            .locator("main")
            .evaluate((el) => el.getBoundingClientRect().width);
        expect(Math.round(width)).toBe(VIEWPORTS.ipad.width);
    });

    test("tags the document so the stylesheet drops its centering", async ({
        page,
        injectAuthState,
    }) => {
        await mockInstallCode(page);
        await openLoggedOut(page, installUrl(), injectAuthState);
        await settle(page);

        await expect(page.locator("html")).toHaveAttribute(
            "data-embed",
            "native"
        );
    });

    test("hides its own header when a host draws the chrome", async ({
        page,
        injectAuthState,
    }) => {
        await mockInstallCode(page);
        await openLoggedOut(page, installUrl(), injectAuthState);
        await settle(page);

        // The page's close button calls `window.close()`, which a web view
        // ignores — so it must not be reachable inside a sheet.
        await expect(page.locator("header")).toHaveCount(0);
    });

    test("keeps its header on a plain web visit", async ({
        page,
        injectAuthState,
    }) => {
        await page.setViewportSize(VIEWPORTS.iphone);
        await mockInstallCode(page);
        await openLoggedOut(
            page,
            installUrl({ embed: undefined, returnScheme: undefined }),
            injectAuthState
        );
        await settle(page);

        await expect(page.locator("header")).toHaveCount(1);
        await shoot(page, "install-web-iphone.png");
    });
});

test.describe("Install page — host bridge", () => {
    test("hands the code over on copy", async ({ page, injectAuthState }) => {
        const results = recordHostResults(page);
        await mockInstallCode(page);
        await openLoggedOut(page, installUrl(), injectAuthState);
        await settle(page);

        await page
            .getByRole("button", { name: /copier|copy/i })
            .first()
            .click();

        // The host rewrites the pasteboard entry with an expiry and
        // `localOnly`, neither of which this page can set.
        await expect
            .poll(() => results.join(" "))
            .toContain(`action=code&sid=s1&value=${INSTALL_CODE}`);
        await expect.poll(() => results.join(" ")).toContain("exp=");
    });

    test("hands the code over even when the clipboard write fails", async ({
        page,
        context,
        injectAuthState,
    }) => {
        const results = recordHostResults(page);
        await mockInstallCode(page);
        // `writeText` rejects on a denied permission, a non-secure context or
        // an unfocused document — the last is routine in an iOS web view. The
        // handoff is what the button is for inside a host, so it must not be
        // taken down with the local write.
        await context.clearPermissions();
        await openLoggedOut(page, installUrl(), injectAuthState);
        await settle(page);

        await page
            .getByRole("button", { name: /copier|copy/i })
            .first()
            .click();

        await expect
            .poll(() => results.join(" "))
            .toContain(`action=code&sid=s1&value=${INSTALL_CODE}`);
    });

    test("writes locally before handing over, so the host's entry wins", async ({
        page,
        injectAuthState,
    }) => {
        await mockInstallCode(page);
        await openLoggedOut(page, installUrl(), injectAuthState);
        // `location.assign` is non-configurable, so the handoff cannot be
        // intercepted in-page; timestamp the write and compare against when
        // the scheme navigation reaches Playwright instead.
        await page.evaluate(() => {
            const clipboard = navigator.clipboard;
            const write = clipboard.writeText.bind(clipboard);
            clipboard.writeText = (text: string) => {
                window.__writeAt ??= performance.timeOrigin + performance.now();
                return write(text);
            };
        });

        const handoffAt = page
            .waitForRequest((r) => r.url().startsWith(`${RETURN_SCHEME}://`))
            .then(() => Date.now());

        await settle(page);
        await page
            .getByRole("button", { name: /copier|copy/i })
            .first()
            .click();

        const handoff = await handoffAt;
        const write = await page.evaluate(() => window.__writeAt);

        // Whichever write lands last is the one the user pastes, and the
        // host's is marked sensitive and, on iOS, expiring. So the page's
        // plain write has to go first.
        expect(write).toBeDefined();
        expect(write ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(handoff);
    });

    test("still fills the clipboard when nothing answers the scheme", async ({
        page,
        injectAuthState,
    }) => {
        await mockInstallCode(page);
        // A shared `/install` link carries `returnScheme` into an ordinary
        // browser, where no host intercepts it. `sendHostResult` cannot tell
        // the difference, so the local write is the only thing that can leave
        // the user with a code.
        await openLoggedOut(page, installUrl(), injectAuthState);
        await settle(page);

        await page
            .getByRole("button", { name: /copier|copy/i })
            .first()
            .click();

        await expect(page.getByText(INSTALL_CODE).first()).toBeVisible();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
            INSTALL_CODE
        );
    });

    test("sends nothing without a return scheme", async ({
        page,
        injectAuthState,
    }) => {
        const results = recordHostResults(page);
        await mockInstallCode(page);
        await openLoggedOut(
            page,
            installUrl({ returnScheme: undefined }),
            injectAuthState
        );
        await settle(page);

        await page
            .getByRole("button", { name: /copier|copy/i })
            .first()
            .click();
        await page.waitForTimeout(500);

        expect(results).toHaveLength(0);
    });
});

test.describe("Install page — degraded", () => {
    test("renders the store link when no code can be minted", async ({
        page,
        injectAuthState,
    }) => {
        await page.setViewportSize(VIEWPORTS.iphone);
        await mockInstallCode(page, null);
        await openLoggedOut(page, installUrl(), injectAuthState);

        // Codeless must never render as an error, nor as a "copy this code"
        // hero with no code beneath it: the store link is the whole surface.
        await expect(page.locator("footer a")).toBeVisible();
        await expect(page.getByText(INSTALL_CODE)).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);

        await shoot(page, "install-codeless.png");
    });

    test("stays codeless when the host forwarded no credential", async ({
        page,
        injectAuthState,
    }) => {
        await page.setViewportSize(VIEWPORTS.iphone);
        await mockInstallCode(page);
        await openLoggedOut(
            page,
            installUrl({ a: undefined }),
            injectAuthState
        );

        // No anonymous id and no checkout token: nothing to mint from, so the
        // page must not even ask.
        await expect(page.locator("footer a")).toBeVisible();
        await expect(page.getByText(INSTALL_CODE)).toHaveCount(0);
    });
});

test.describe("Install page — short link", () => {
    test("`/i` with a compact merchant and a proof mints for the derived anonymous id", async ({
        page,
        injectAuthState,
    }) => {
        const [fixture] = goldenProofs.fixtures;
        await mockInstallCode(page);
        const mint = page.waitForRequest((request) =>
            request.url().endsWith("/user/identity/install-code/generate")
        );
        await openLoggedOut(
            page,
            `/i?m=${compactUuid(fixture.merchantId)}#p=${fixture.proof}`,
            injectAuthState
        );
        await settle(page);

        expect((await mint).postDataJSON()).toEqual({
            merchantId: fixture.merchantId,
            anonymousId: fixture.anonymousId,
            proof: fixture.proof,
        });
    });
});

test.describe("Install page — advertised reward", () => {
    const TITLE = {
        en: new RegExp(`^Don't lose your ${REFERRER_REWARD_EUR}\\s?€`),
        fr: new RegExp(`^Ne perds pas tes ${REFERRER_REWARD_EUR}\\s?€`),
    } as const;

    for (const lng of ["en", "fr"] as const) {
        test(`names the amount in ${lng}`, async ({
            page,
            injectAuthState,
        }) => {
            await page.setViewportSize(VIEWPORTS.iphone);
            await mockInstallCode(page);
            await openLoggedOut(page, installUrl({ lng }), injectAuthState);
            await settle(page);

            await expect(page.getByRole("heading", { level: 1 })).toHaveText(
                TITLE[lng]
            );
        });
    }
});

test.describe("Install page — subscription plan", () => {
    const TITLE = {
        en: new RegExp(
            `^Don't lose your rewards, up to ${PLAN_REWARD_EUR}\\s?€`
        ),
        fr: new RegExp(
            `^Ne perds pas tes récompenses, jusqu'à ${PLAN_REWARD_EUR}\\s?€`
        ),
    } as const;

    for (const lng of ["en", "fr"] as const) {
        test(`words the amount as a ceiling in ${lng}`, async ({
            page,
            injectAuthState,
        }) => {
            await page.setViewportSize(VIEWPORTS.iphone);
            await mockInstallCode(page);
            await mockPlanReward(page);
            await openLoggedOut(page, installUrl({ lng }), injectAuthState);
            await settle(page);

            await expect(page.getByRole("heading", { level: 1 })).toHaveText(
                TITLE[lng]
            );
        });
    }
});

test.describe("Install page — subscription plan with no ceiling", () => {
    const TITLE = {
        en: new RegExp(`^Don't lose your rewards, from ${PLAN_FLOOR_EUR}\\s?€`),
        fr: new RegExp(
            `^Ne perds pas tes récompenses, à partir de ${PLAN_FLOOR_EUR}\\s?€`
        ),
    } as const;

    for (const lng of ["en", "fr"] as const) {
        test(`words the amount as a floor in ${lng}`, async ({
            page,
            injectAuthState,
        }) => {
            await page.setViewportSize(VIEWPORTS.iphone);
            await mockInstallCode(page);
            await mockPlanFloorReward(page);
            await openLoggedOut(page, installUrl({ lng }), injectAuthState);
            await settle(page);

            await expect(page.getByRole("heading", { level: 1 })).toHaveText(
                TITLE[lng]
            );
        });
    }
});

test.describe("Install page — no advertisable reward", () => {
    const COPY = {
        en: {
            title: "One last step!",
            installed: "You're all set. Open the app to continue.",
            openWallet: "Open Frak",
        },
        fr: {
            title: "Plus qu'une étape !",
            installed: "C'est prêt. Ouvre l'app pour continuer.",
            openWallet: "Ouvrir Frak",
        },
    } as const;

    // An amount interpolated as "" strands the words that surround it.
    const STRANDED = /lose your\s*!|perds pas tes\s+!|claim\s*$|récupère\s*$/;

    for (const lng of ["en", "fr"] as const) {
        test(`names no amount in ${lng}`, async ({ page, injectAuthState }) => {
            await page.setViewportSize(VIEWPORTS.iphone);
            await mockInstallCode(page);
            await mockNoReward(page);
            await openLoggedOut(page, installUrl({ lng }), injectAuthState);
            await settle(page);

            const heading = page.getByRole("heading", { level: 1 });
            await expect(heading).toContainText(COPY[lng].title);
            await expect(heading).not.toHaveText(STRANDED);
        });

        test(`names no amount without a code in ${lng}`, async ({
            page,
            injectAuthState,
        }) => {
            await page.setViewportSize(VIEWPORTS.iphone);
            await mockInstallCode(page);
            await mockNoReward(page);
            await openLoggedOut(
                page,
                installUrl({ lng, a: undefined }),
                injectAuthState
            );

            await expect(page.getByRole("heading", { level: 1 })).toHaveText(
                COPY[lng].title
            );
        });

        test(`offers a plain open button once installed in ${lng}`, async ({
            page,
            injectAuthState,
        }) => {
            await page.setViewportSize(VIEWPORTS.iphone);
            await mockInstallCode(page);
            await mockNoReward(page);
            await openLoggedOut(
                page,
                `${installUrl({ lng })}#probe=ok&installed=1`,
                injectAuthState
            );

            await expect(page.getByRole("heading", { level: 1 })).toHaveText(
                COPY[lng].installed
            );
            await expect(page.locator("footer a")).toHaveText(
                COPY[lng].openWallet
            );
        });
    }
});
