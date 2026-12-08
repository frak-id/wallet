import { join } from "node:path";
import type { MerchantReward } from "@frak-labs/core-sdk";
import { selectBestReward } from "@frak-labs/core-sdk/rewards";
import type { Locator } from "@playwright/test";
import { escapeRegExp, translatedPattern } from "../../common";
import type { AdminKey } from "../admin";
import type { Segment, ShopifyScenario, ShopifyStudio } from "../studio";

const stepDone = ({ app, t }: ShopifyStudio, step: number) =>
    app.getByText(
        translatedPattern(t, "stepper.completedStep", {
            completedStep: step,
            totalSteps: undefined,
        })
    );

/** How many steps the guide counts as done; later steps already done on a re-recorded store are in it. */
async function completedSteps({ app, t }: ShopifyStudio) {
    const pattern = translatedPattern(t, "stepper.completedStep", {
        completedStep: undefined,
        totalSteps: undefined,
    });
    const text = await app.getByText(pattern).textContent();
    return Number(pattern.exec(text ?? "")?.groups?.completedStep);
}

const stepPanel = ({ app }: ShopifyStudio, step: number) =>
    app.locator(`#stepper-step${step}-collapsible`);

/** Steps 2 to 4: the guide opens the step, the merchant reads it and clicks its one button. */
function oneClickStep(
    step: 2 | 3 | 4,
    buttonKey: string,
    description: string
): Segment {
    return {
        id: `step${step}`,
        description,
        async run(s) {
            await s.openApp();
            s.markStart();
            const panel = stepPanel(s, step);
            await s.expect(panel).toBeVisible();
            await s.read(s.t(`stepper.step${step}.description`));
            const before = await completedSteps(s);
            await s.click(
                panel.getByRole("button", { name: s.t(buttonKey), exact: true })
            );
            await s
                .expect(stepDone(s, before + 1))
                .toBeVisible({ timeout: 60_000 });
            await s.pause(2500);
        },
    };
}

/** The merchant opens the theme editor from a button, then adds one block there and saves. */
async function editTheme(
    s: ShopifyStudio,
    open: Locator,
    addInEditor: (s: ShopifyStudio) => Promise<void>
) {
    await s.guidedClick(open);
    await s.waitForEditor();
    await addInEditor(s);
    await s.pause(1500);
    await s.saveThemeAndReturn();
}

const finishCard = (
    { app }: ShopifyStudio,
    titleKey: string,
    t: ShopifyStudio["t"]
) =>
    app.locator("s-box", {
        has: app.getByRole("heading", { name: t(titleKey) }),
    });

/** Step 5: the last step of the guide; once the Listener is on, the guide gives way to the finished dashboard. */
const step5: Segment = {
    id: "step5",
    description:
        "Step 5: theme editor, switches on the Frak Listener app embed, saves, returns to the finished guide.",
    async run(s) {
        await s.openApp();
        s.markStart();
        const panel = stepPanel(s, 5);
        await s.expect(panel).toBeVisible();
        await s.read(s.t("stepper.step5.description"));
        await editTheme(
            s,
            panel.getByRole("button", {
                name: s.t("stepper.step5.link"),
                exact: true,
            }),
            async (s) => {
                await s
                    .expect(
                        s.editor.getByRole("heading", {
                            name: s.admin("appEmbeds"),
                        })
                    )
                    .toBeVisible();
                const enable = s.editor.getByRole("button", {
                    name: s.admin("enableEmbed", { name: s.block("listener") }),
                });
                await s.expect(enable).toBeVisible();
                await s.guidedClick(enable);
            }
        );
        await s
            .expect(s.app.getByRole("heading", { name: s.t("stepper.title") }))
            .toBeHidden({ timeout: 60_000 });
        await s
            .expect(
                s.app
                    .getByRole("heading", { name: s.t("optionalSetup.title") })
                    .first()
            )
            .toBeVisible();
        await s.pause(4000);
    },
    async reset(s) {
        await s.openEditor("?context=apps");
        const name = s.block("listener");
        const disable = s.editor.getByRole("button", {
            name: s.admin("disableEmbed", { name }),
        });
        const enable = s.editor.getByRole("button", {
            name: s.admin("enableEmbed", { name }),
        });
        await s.expect(enable.or(disable)).toBeVisible();
        if (await disable.isVisible()) {
            await s.click(disable);
            await s.saveTheme();
            await s.page.waitForTimeout(2500);
            await s.openEditor("?context=apps");
            await s.expect(enable).toBeVisible();
        }
    },
};

/** A link of the app's own section in the admin sidebar. */
const appNavLink = ({ page, t }: ShopifyStudio, key: string) =>
    page
        .getByRole("navigation")
        .first()
        .getByRole("link", { name: t(key), exact: true });

const budget: Segment = {
    id: "budget",
    description:
        "Reward budget page: types an amount, Add funds, then Shopify's billing screen, left unapproved; returns to the app.",
    async run(s) {
        await s.openApp();
        s.markStart();
        await s.guidedClick(appNavLink(s, "navigation.funding"));
        await s
            .expect(
                s.app.getByRole("heading", {
                    level: 1,
                    name: s.t("funding.title"),
                })
            )
            .toBeVisible({ timeout: 60_000 });
        const amount = s.app.getByRole("spinbutton", {
            name: s.t("status.purchase.amountToFund"),
        });
        await s.moveTo(amount);
        await s.read(s.t("status.purchase.twoStepNotice"));
        await s.type(amount, "100", 150);
        await s.guidedClick(
            s.app.getByRole("button", {
                name: s.t("status.purchase.fundBank"),
                exact: true,
            })
        );
        await s
            .expect(s.app.getByText(s.t("status.purchase.confirmNow")))
            .toBeVisible({ timeout: 30_000 });
        // Shopify's billing screen opens in a new tab, which the recorder follows in this one.
        await s.guidedClick(
            s.app
                .getByRole("button", {
                    name: s.t("status.purchase.confirm"),
                    exact: true,
                })
                .first()
        );
        await s.page.waitForURL(/\/charges\//, { timeout: 60_000 });
        const title = s.page.getByRole("heading", { level: 1 }).first();
        await s.expect(title).toBeVisible({ timeout: 60_000 });
        await s.moveTo(title);
        await s.pause(3500);
        await s.guidedClick(
            s.page
                .getByRole("navigation")
                .first()
                .getByRole("link", { name: s.shopifyApp.name, exact: true })
        );
        await s.openApp();
    },
};

const campaigns: Segment = {
    id: "campaigns",
    description:
        "Campaigns page: Create a campaign, which opens the Frak dashboard in a new tab (the video continues with the dashboard recording).",
    async run(s) {
        await s.openApp();
        s.markStart();
        await s.guidedClick(appNavLink(s, "navigation.campaigns"));
        const create = s.app
            .getByRole("button", {
                name: s.t("campaigns.createNew"),
                exact: true,
            })
            .first();
        await s.expect(create).toBeVisible({ timeout: 60_000 });
        await s.moveTo(create);
        await s.read(s.t("campaigns.description"));
        // The clip stops on the click: the video goes on with the dashboard's own recording.
        await s.click(create);
        await s.pause(600);
    },
};

/** The demo brand uploaded by the appearance segment; SVG, so Frak's crop step is skipped. */
const ASSETS = join(import.meta.dirname, "../assets");
const STORE_DESCRIPTION = {
    en: "Snowboards and gear designed in the Alps.",
    fr: "Snowboards et accessoires conçus dans les Alpes.",
};

/** Clicks a drop zone's button and answers the file picker, which Playwright keeps off screen. */
async function upload(s: ShopifyStudio, target: Locator, file: string) {
    const [chooser] = await Promise.all([
        s.page.waitForEvent("filechooser"),
        s.guidedClick(target),
    ]);
    await chooser.setFiles(join(ASSETS, file));
    await s
        .expect(s.app.getByText(s.t("common.imageUploaded")).first())
        .toBeVisible({ timeout: 30_000 });
    await s.pause(1500);
}

const storefrontUrl = (s: ShopifyStudio, path = "") =>
    `https://${s.store}.myshopify.com${path}`;

const AMBASSADOR_PAGE = "/apps/ambassador";

/** A page of the Frak app inside the Shopify admin. */
const appPageUrl = (s: ShopifyStudio, page: "appearance" | "ambassador") =>
    `https://admin.shopify.com/store/${s.store}/apps/${s.shopifyApp.handle}/app/${page}`;

/** Development stores keep a storefront password; entering it once lets the live page show instead of the password screen. */
async function unlockStorefront(s: ShopifyStudio) {
    await s.page.goto(
        `https://admin.shopify.com/store/${s.store}/online_store/preferences`
    );
    const label = s.admin("storefrontPassword");
    let password = "";
    for (let attempt = 0; attempt < 60 && !password; attempt++) {
        await s.page.waitForTimeout(1000);
        for (const frame of s.page.frames()) {
            const field = frame.getByLabel(label, { exact: true });
            if (await field.count().catch(() => 0))
                password = await field.first().inputValue();
        }
    }
    if (!password)
        throw new Error(
            `No "${label}" field on ${s.store}'s Online Store preferences`
        );
    await s.page.goto(storefrontUrl(s, "/password"));
    // Some themes hide the field behind an "Enter using password" toggle; off camera, submit the form directly.
    await s.page
        .locator('input[type="password"]')
        .first()
        .evaluate((input, value) => {
            if (!(input instanceof HTMLInputElement) || !input.form)
                throw new Error("The storefront password field has no form");
            input.value = value;
            input.form.submit();
        }, password);
    await s.page.waitForURL((url) => !url.pathname.startsWith("/password"));
    const accept = s.page.getByRole("button", { name: /^(Accept|Accepter)$/ });
    await accept.waitFor({ timeout: 5000 }).catch(() => {});
    if (await accept.isVisible()) await accept.click();
}

/** The storefront keeps serving the "not found" version for a while after publishing; wait it out off camera. */
async function waitForLivePage(s: ShopifyStudio) {
    const url = storefrontUrl(s, AMBASSADOR_PAGE);
    for (let attempt = 0; attempt < 90; attempt++) {
        const body = await (await s.page.request.get(url)).text();
        // The class names also sit in the page's <style>; this attribute is only on the live markup.
        if (body.includes("data-frak-amb-page=")) return;
        await s.page.waitForTimeout(2000);
    }
    throw new Error(`${url} still shows no published page after 3 minutes`);
}

const ambassador: Segment = {
    id: "ambassador",
    description:
        "Ambassador page: Publish my page and Shopify's data access request, up to the click on See my page.",
    async run(s) {
        await unlockStorefront(s);
        await s.openApp();
        s.markStart();
        await s.guidedClick(appNavLink(s, "navigation.ambassador"));
        // "Publish again" only shows on a store whose page was hidden by `reset`.
        const publish = s.app
            .getByRole("button", {
                name: s.t("ambassadorPage.publish.action"),
                exact: true,
            })
            .or(
                s.app.getByRole("button", {
                    name: s.t("ambassadorPage.publish.actionAgain"),
                    exact: true,
                })
            );
        await s.expect(publish).toBeVisible({ timeout: 60_000 });
        await s.moveTo(publish);
        await s.read(s.t("ambassadorPage.publish.pitch"));
        await s.guidedClick(publish);
        const grant = s.page
            .getByRole("dialog")
            .getByRole("button", { name: s.admin("grantAccess"), exact: true });
        await s.expect(grant).toBeVisible({ timeout: 30_000 });
        await s.pause(2000);
        await s.guidedClick(grant);
        const see = s.app.getByRole("button", {
            name: s.t("ambassadorPage.live.see"),
        });
        await s.expect(see).toBeVisible({ timeout: 60_000 });
        await waitForLivePage(s);
        await s.pause(1500);
        // The live page opens in a new tab, which the recorder follows in this one; `ambassadorLive` films it.
        await s.guidedClick(see);
    },
    async reset(s) {
        await s.page.goto(appPageUrl(s, "ambassador"));
        const hide = s.app.getByRole("button", {
            name: s.t("ambassadorPage.hide.action"),
            exact: true,
        });
        await s
            .expect(s.app.getByRole("heading", { level: 1 }))
            .toBeVisible({ timeout: 60_000 });
        await s.page.waitForTimeout(3000);
        if (await hide.count()) {
            await hide.first().click();
            // App Bridge mirrors the confirm dialog; its button stays hidden in the app's own DOM.
            await hide.last().dispatchEvent("click");
            await s
                .expect(
                    s.app.getByRole("button", {
                        name: s.t("ambassadorPage.publish.actionAgain"),
                    })
                )
                .toBeVisible({ timeout: 30_000 });
        }
        // Runs in the app frame, where App Bridge's `shopify` global has no types on this side.
        const frame = s.page.frames().find((f) => f.name() === "app-iframe");
        await frame?.evaluate(`(async () => {
            const { granted } = await shopify.scopes.query();
            const optional = granted.filter((scope) => /online_store_(pages|navigation)|app_proxy/.test(scope));
            if (optional.length) await shopify.scopes.revoke(optional);
        })()`);
    },
};

const ambassadorLive: Segment = {
    id: "ambassadorLive",
    description:
        "The published ambassador page on the storefront, scrolled from the top.",
    async run(s) {
        const url = storefrontUrl(s, AMBASSADOR_PAGE);
        const followed = await s.page
            .waitForURL(/\/apps\/ambassador/, { timeout: 15_000 })
            .then(() => true)
            .catch(() => false);
        if (!followed) {
            await unlockStorefront(s);
            await s.page.goto(url);
        }
        await s.page.waitForURL(/\/apps\/ambassador/, { timeout: 60_000 });
        await s.page.getByRole("heading", { level: 1 }).first().waitFor();
        await s.page.waitForTimeout(1500);
        s.markStart();
        await s.pause(2000);
        await s.point(1150, 650);
        await s.pause(4000);
        for (const delta of [550, 650, 700]) {
            await s.page.mouse.wheel(0, delta);
            await s.pause(5000);
        }
    },
    // Only views the page: `ambassador`'s reset undoes the publish.
    async reset() {},
};

const appearance: Segment = {
    id: "appearance",
    description:
        "Appearance page: logo for the sharing page, then the store's listing in the Frak app (switch, logo, cover, description), each saved.",
    async run(s) {
        await s.openApp();
        s.markStart();
        await s.guidedClick(appNavLink(s, "navigation.appearance"));
        const addFiles = s.app.getByRole("button", {
            name: s.admin("addFiles"),
            exact: true,
        });
        await s.expect(addFiles.first()).toBeVisible({ timeout: 60_000 });
        await s.moveTo(addFiles.first());
        await s.read(s.t("customizations.logo.description"));
        await upload(s, addFiles.first(), "alto-logo.svg");
        await s.guidedClick(
            s.page.getByRole("button", {
                name: s.t("customizations.save"),
                exact: true,
            })
        );
        await s.pause(1500);

        await s.guidedClick(
            s.app.getByRole("button", {
                name: s.t("appearance.tabs.inFrakApp"),
                exact: true,
            })
        );
        const shown = s.app.getByRole("checkbox", {
            name: s.t("appearance.explorer.enabledLabel"),
        });
        await s.expect(shown).toBeVisible();
        if (await shown.isChecked())
            throw new Error(
                `${s.store} already shows its store in the Frak app: re-run with --reset`
            );
        await s.guidedClick(shown);
        await upload(s, addFiles.nth(0), "alto-logo.svg");
        await upload(s, addFiles.nth(1), "alto-cover.svg");
        await s.type(
            s.app.getByRole("textbox", {
                name: s.t("appearance.explorer.descriptionLabel"),
            }),
            STORE_DESCRIPTION[s.lang],
            40
        );
        await s.pause(800);
        await s.page.mouse.wheel(0, 700);
        await s.pause(2500);
        await s.guidedClick(
            s.page.getByRole("button", {
                name: s.t("appearance.explorer.save"),
                exact: true,
            })
        );
        await s.pause(3000);
    },
    async reset(s) {
        const save = s.page.getByRole("button", {
            name: s.t("customizations.save"),
            exact: true,
        });
        const saveIfDirty = async () => {
            await s.page.waitForTimeout(1000);
            if (!(await save.isVisible())) return;
            await save.click();
            await s.expect(save).toBeHidden({ timeout: 30_000 });
        };
        const clearImages = async () => {
            const remove = s.app.getByRole("button", {
                name: s.t("common.removeImage"),
                exact: true,
            });
            while (await remove.count()) {
                await remove.first().click();
                await s.page.waitForTimeout(500);
            }
        };
        await s.page.goto(appPageUrl(s, "appearance"));
        await s
            .expect(s.app.getByRole("heading", { level: 1 }))
            .toBeVisible({ timeout: 60_000 });
        await s.page.waitForTimeout(3000);
        await clearImages();
        await saveIfDirty();
        await s.app
            .getByRole("button", {
                name: s.t("appearance.tabs.inFrakApp"),
                exact: true,
            })
            .click();
        const shown = s.app.getByRole("checkbox", {
            name: s.t("appearance.explorer.enabledLabel"),
        });
        await s.expect(shown).toBeVisible();
        if (await shown.isChecked()) await shown.click();
        await clearImages();
        await s.app
            .getByRole("textbox", {
                name: s.t("appearance.explorer.descriptionLabel"),
            })
            .fill("");
        await saveIfDirty();
    },
};

const checkoutEditorUrl = (s: ShopifyStudio) =>
    `https://${s.store}.myshopify.com/admin/settings/checkout/editor?page=thank-you&context=apps`;

const thankYou: Segment = {
    id: "thankYou",
    description:
        "Appearance page: Open the checkout editor, add the Frak card to the thank-you page and save.",
    async run(s) {
        await s.openApp();
        s.markStart();
        await s.guidedClick(appNavLink(s, "navigation.appearance"));
        const open = s.app.getByRole("button", {
            name: s.t("appearance.checkoutExtension.link"),
            exact: true,
        });
        await s.expect(open).toBeAttached({ timeout: 60_000 });
        await s.moveTo(open);
        await s.read(s.t("appearance.checkoutExtension.description"));
        // The editor opens in a new tab, which the recorder follows in this one.
        await s.guidedClick(open);
        await s.page.waitForURL(/\/settings\/checkout\/editor/, {
            timeout: 60_000,
        });
        const add = s.page.getByRole("button", {
            name: s.admin("addBlock"),
            exact: true,
        });
        await s.expect(add).toBeVisible({ timeout: 90_000 });
        await s.pause(2000);
        await s.guidedClick(add);
        // The menu lists the thank-you page first, then the order status page.
        await s.guidedClick(
            s.page.getByRole("menu").getByRole("button").first()
        );
        const card = s.page
            .frameLocator('iframe[name="CheckoutEditorPreview"]')
            .getByText(/reward|récompense/i)
            .first();
        await s.expect(card).toBeVisible({ timeout: 30_000 });
        await s.moveTo(card);
        await s.pause(5000);
        const save = s.page.getByRole("button", {
            name: s.admin("save"),
            exact: true,
        });
        await s.guidedClick(save);
        await s.expect(save).toBeDisabled({ timeout: 30_000 });
        await s.pause(3000);
    },
    async reset(s) {
        await s.page.goto(checkoutEditorUrl(s));
        const added = s.page.getByRole("button", {
            name: new RegExp(`^${s.admin("addedBlocks")} [1-9]`),
        });
        const empty = s.page.getByRole("button", {
            name: `${s.admin("addedBlocks")} 0`,
        });
        await s.expect(added.or(empty)).toBeVisible({ timeout: 90_000 });
        if (await empty.isVisible()) return;
        await added.click();
        await s.page
            .getByRole("button", { name: s.admin("goToBlock"), exact: true })
            .first()
            .click();
        await s.page
            .getByRole("button", { name: s.admin("removeBlock"), exact: true })
            .click();
        const save = s.page.getByRole("button", {
            name: s.admin("save"),
            exact: true,
        });
        await save.click();
        await s.expect(save).toBeDisabled({ timeout: 30_000 });
    },
};

/** The test-data product the customer video opens; any product with the share button would do. */
const SHARE_PRODUCT = "the-complete-snowboard";

const eur = (amount: number) => ({
    amount,
    eurAmount: amount,
    usdAmount: amount * 1.17,
    gbpAmount: amount * 0.85,
});

/** A dev store cannot run a funded campaign, so the customer video stages one: €5 for each side. */
const DEMO_REWARD: MerchantReward = {
    campaignId: "00000000-0000-4000-8000-000000000000",
    name: "Demo",
    interactionTypeKey: "purchase",
    referrer: { payoutType: "fixed", amount: eur(5) },
    referee: { payoutType: "fixed", amount: eur(5) },
    conditions: [],
    expiresAt: null,
};

const pick = <T extends string>(options: readonly T[], value: string | null) =>
    options.find((option) => option === value);

/** Answers the reward requests of the recorder's browser only, the way the backend would for `DEMO_REWARD`. */
async function stageDemoReward(s: ShopifyStudio) {
    await s.page
        .context()
        .route("**/user/merchant/estimated-rewards**", async (route) => {
            if (route.request().method() !== "GET") return route.continue();
            const response = await route.fetch();
            const query = new URL(route.request().url()).searchParams;
            const rewards = [DEMO_REWARD];
            const best =
                query.get("formatted") === "1"
                    ? selectBestReward(rewards, {
                          currency: pick(
                              ["eur", "usd", "gbp"] as const,
                              query.get("currency")
                          ),
                          targetInteraction: pick(
                              [
                                  "referral",
                                  "create_referral_link",
                                  "purchase",
                              ] as const,
                              query.get("targetInteraction")
                          ),
                          audience: pick(
                              ["referrer", "referee"] as const,
                              query.get("audience")
                          ),
                      })
                    : undefined;
            await route.fulfill({
                response,
                json: { rewards, ...(best && { best }) },
            });
        });
}

const customerShare: Segment = {
    id: "customerShare",
    description:
        "What a customer sees: the share button on a product page, Frak's sharing window, Copy link.",
    async run(s) {
        await unlockStorefront(s);
        await stageDemoReward(s);
        await s.page.goto(storefrontUrl(s, `/products/${SHARE_PRODUCT}`));
        const listener = s.page.frameLocator('iframe[src*="/listener"]');
        await listener.locator("body").waitFor({ state: "attached" });
        // The listener caches a language on the wallet origin; drop it so this take follows the browser, like a first visit.
        const frame = s.page
            .frames()
            .find((f) => f.url().includes("/listener"));
        await frame?.evaluate(() => {
            localStorage.removeItem("i18nextLng");
            sessionStorage.removeItem("i18nextLng");
        });
        await s.page.reload();
        // The label is the merchant's own text, so match Frak's component instead.
        const share = s.page.locator("frak-button-share button").first();
        await s.expect(share).toBeVisible({ timeout: 60_000 });
        await s.page.waitForTimeout(3000);
        s.markStart();
        await s.pause(2000);
        await s.moveTo(share);
        await s.pause(2000);
        await s.guidedClick(share);
        const copy = listener.getByRole("button", {
            name: s.lang === "fr" ? "Copier le lien" : "Copy link",
        });
        await s.expect(copy).toBeVisible({ timeout: 30_000 });
        await s.pause(6000);
        await s.guidedClick(copy);
        await s.pause(5000);
    },
    // Sharing changes nothing on the store.
    async reset() {},
};

/** Steps 6 and 7: "Finish your setup" cards on the dashboard, each opening the theme editor to add one block. */
function finishStep(
    step: 6 | 7,
    card: "shareButton" | "banner",
    description: string,
    addInEditor: (s: ShopifyStudio) => Promise<void>
): Segment {
    return {
        id: `step${step}`,
        description,
        async run(s) {
            await s.openApp();
            s.markStart();
            const done = finishCard(s, `optionalSetup.${card}.title`, s.t);
            await s.expect(done).toBeVisible();
            await editTheme(
                s,
                done.getByRole("button", {
                    name: s.t(`optionalSetup.${card}.cta`),
                    exact: true,
                }),
                addInEditor
            );
            await s.expect(done).toBeHidden({ timeout: 60_000 });
            await s.pause(step < 7 ? 2500 : 5000);
        },
    };
}

/** A section's or block's row in the editor's sidebar tree; the innermost row wins when a section holds the block. */
const treeRow = ({ editor, admin }: ShopifyStudio, name: AdminKey) =>
    editor
        .getByRole("listitem")
        .filter({
            has: editor.getByRole("button", { name: admin(name), exact: true }),
        })
        .last();

/** The "+" the sidebar shows between two rows; the editor wraps it next to the row's own wrapper. */
const insertionPoint = (
    s: ShopifyStudio,
    row: AdminKey,
    side: "before" | "after",
    add: "addBlock" | "addSection"
) =>
    treeRow(s, row)
        .locator(
            `xpath=../${side === "before" ? "preceding" : "following"}-sibling::span[1]`
        )
        .getByRole("button", { name: s.admin(add), exact: true });

/** Picks one of the app's blocks in the "Apps" tab of the editor's add dialog. */
async function pickAppBlock(
    s: ShopifyStudio,
    tab: "appBlocksTab" | "apps",
    block: string
) {
    const dialog = s.editor.getByRole("dialog");
    await s.guidedClick(
        dialog.getByRole("button", { name: s.admin(tab), exact: true })
    );
    await s.guidedClick(
        dialog
            .getByRole("button", {
                name: new RegExp(`^${escapeRegExp(block)}`),
            })
            .first()
    );
    await s.pause(2500);
}

const install: Segment = {
    id: "install",
    description:
        "Shopify's install screen for the app: what it asks access to, then Install, ending on the setup guide.",
    async run(s) {
        const { page, admin, shopifyApp } = s;
        await page.goto(
            `https://admin.shopify.com/store/${s.store}/oauth/install?client_id=${shopifyApp.clientId}`
        );
        const installButton = page.getByRole("button", {
            name: admin("install"),
            exact: true,
        });
        await s
            .expect(
                installButton,
                `No install screen: is ${shopifyApp.name} already installed on ${s.store}? Uninstall it first.`
            )
            .toBeVisible({ timeout: 30_000 });
        s.markStart();
        await s.point(640, 420);
        await s.pause(4500);
        await s.click(installButton);
        await s.openApp();
    },
};

const step1: Segment = {
    id: "step1",
    description:
        "Step 1: reads the guide, clicks the button that registers the store with Frak.",
    async run(s) {
        await s.openApp();
        s.markStart();
        // The cursor follows what the viewer reads, so the screen never sits still before the click.
        const intro = s.t("stepper.description");
        await s.moveTo(s.app.getByText(intro, { exact: true }));
        await s.read(intro);
        const panel = stepPanel(s, 1);
        await s.expect(panel).toBeVisible();
        const connect = panel.getByRole("button", {
            name: s.t("status.modal.button"),
            exact: true,
        });
        await s.moveTo(connect);
        await s.read(s.t("stepper.step1.description"));
        await s.click(connect);
        await s.expect(stepDone(s, 1)).toBeVisible({ timeout: 90_000 });
        await s.pause(2500);
    },
};

export const shopifySetup: ShopifyScenario = {
    name: "shopify-setup",
    description:
        "From Shopify's install screen to a complete Frak setup, step by step.",
    segments: [
        install,
        step1,
        oneClickStep(
            2,
            "pixel.actions.cta.connect",
            "Step 2: turns on order tracking (the web pixel)."
        ),
        oneClickStep(
            3,
            "webhook.actions.cta.connect",
            "Step 3: connects order tracking to Shopify (webhook)."
        ),
        oneClickStep(
            4,
            "webhook.actions.cta.frakConnect",
            "Step 4: connects order tracking to Frak."
        ),
        step5,
        budget,
        campaigns,
        finishStep(
            6,
            "shareButton",
            "Step 6: product page in the theme editor, adds the Frak Sharing Button block under the buy buttons, saves, returns.",
            async (s) => {
                await s.dismissRestoreNotice();
                // The arrow lists the blocks without selecting the section, whose settings would shrink the list to a few rows.
                await s.guidedClick(
                    treeRow(s, "productInformation")
                        .getByRole("button", { name: s.admin("openSubItems") })
                        .first()
                );
                await s.guidedClick(
                    insertionPoint(s, "buyButtons", "after", "addBlock")
                );
                await pickAppBlock(
                    s,
                    "appBlocksTab",
                    s.block("referral_button")
                );
            }
        ),
        finishStep(
            7,
            "banner",
            "Step 7: theme editor, adds the Frak Banner section to the Header group under the store's header, saves, returns to the finished setup.",
            async (s) => {
                await s.guidedClick(
                    s.editor.getByRole("button", {
                        name: s.admin("openSectionsPanel"),
                    })
                );
                await s.dismissRestoreNotice();
                // The Header group shows on every page, where a referral link can land; the Template group is the home page only.
                await s.guidedClick(
                    insertionPoint(s, "header", "after", "addSection")
                );
                await pickAppBlock(s, "apps", s.block("banner"));
            }
        ),
        ambassador,
        ambassadorLive,
        appearance,
        thankYou,
        customerShare,
    ],
};
