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
            await s.moveTo(done.getByRole("heading"));
            await s.read(s.t(`optionalSetup.${card}.description`));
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
            "Step 7: theme editor on the home page, adds the Frak Banner section above the first one, saves, returns to the finished setup.",
            async (s) => {
                await s.guidedClick(
                    s.editor.getByRole("button", {
                        name: s.admin("openSectionsPanel"),
                    })
                );
                await s.dismissRestoreNotice();
                await s.guidedClick(
                    insertionPoint(s, "imageBanner", "before", "addSection")
                );
                await pickAppBlock(s, "apps", s.block("banner"));
            }
        ),
    ],
};
