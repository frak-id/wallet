import type { Scenario, Studio } from "../studio";

const WIZARD = "campaigns.create";
const TITLE = { fr: "Parrainage ventes hiver", en: "Winter sales referral" };

async function continueTo(
    { page, t, expect, click, point, pause }: Studio,
    step: string
) {
    const button = page.getByRole("button", {
        name: t(`${WIZARD}.actions.continue`),
        exact: true,
    });
    await expect(button).toBeEnabled();
    await click(button);
    await page.waitForURL(new RegExp(`/${step}$`), { timeout: 8000 });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await point(640, 420);
    await pause(900);
}

async function openWizardFromCampaignList({
    page,
    t,
    expect,
    click,
    pause,
}: Studio) {
    await click(
        page.getByRole("link", {
            name: t("shell.pages.campaignsList.nav"),
            exact: true,
        })
    );
    await page.waitForURL(/\/campaigns\/list$/);
    await pause(1400);
    await click(
        page
            .getByRole("link", { name: t("campaigns.actions.newCampaign") })
            .first()
    );
    await page.waitForURL(/\/draft\/new$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await pause(900);
}

async function basics(studio: Studio) {
    const { page, lang, t, type, pause, openHelp } = studio;
    await openHelp();
    await type(
        page.getByRole("textbox", { name: t(`${WIZARD}.basics.title.label`) }),
        TITLE[lang]
    );
    await pause(700);
    await continueTo(studio, "goals");
}

async function salesGoal(studio: Studio) {
    const { page, t, expect, click, pause } = studio;
    await click(
        page.getByText(t(`${WIZARD}.goals.options.sales.title`), {
            exact: true,
        })
    );
    await expect(page.locator("#goal-sales")).toBeChecked();
    await pause(900);
    await continueTo(studio, "territory");
}

async function france(studio: Studio) {
    const { page, t, click, type, pause } = studio;
    const dialog = page.getByRole("dialog");
    await click(
        page.getByRole("combobox", {
            name: t(`${WIZARD}.territory.card.placeholder`),
        })
    );
    await type(
        dialog.getByRole("textbox", {
            name: t(`${WIZARD}.territory.card.search`),
        }),
        "France",
        70
    );
    await pause(400);
    await click(dialog.getByRole("checkbox", { name: "France" }));
    await pause(500);
    await page.keyboard.press("Escape");
    await pause(700);
    await continueTo(studio, "budget");
}

async function budget(studio: Studio) {
    const { page, t, click, type, pause, openHelp } = studio;
    await openHelp();
    await type(
        page.getByRole("spinbutton", { name: t(`${WIZARD}.budget.cap.label`) }),
        "2000",
        90
    );
    await pause(900);
    await click(
        page.getByText(t(`${WIZARD}.budget.schedule.immediate.title`), {
            exact: true,
        })
    );
    await pause(700);
    await continueTo(studio, "products");
}

async function allProducts(studio: Studio) {
    const { page, t, moveTo, pause } = studio;
    await moveTo(
        page.getByText(t(`${WIZARD}.products.mode.all.title`), { exact: true })
    );
    await pause(1100);
    await continueTo(studio, "reward");
}

async function percentageReward(studio: Studio) {
    const { page, t, click, type, pause, openHelp } = studio;
    await openHelp();
    await click(
        page.getByText(t(`${WIZARD}.reward.model.percentage.title`), {
            exact: true,
        })
    );
    await pause(500);
    await type(
        page.getByRole("spinbutton", {
            name: t(`${WIZARD}.reward.percentage.cpaLabel`),
        }),
        "10",
        120
    );
    await pause(700);
    await click(
        page.getByRole("button", { name: t(`${WIZARD}.reward.cpa.applyReco`) })
    );
    await pause(1100);
    await type(
        page.getByRole("spinbutton", {
            name: t(`${WIZARD}.reward.eligibility.minPurchaseLabel`),
        }),
        "30",
        120
    );
    await type(
        page.getByRole("spinbutton", {
            name: t(`${WIZARD}.reward.lockup.durationLabel`),
        }),
        "14",
        120
    );
    await pause(700);
    await continueTo(studio, "referral-chain");
}

async function reviewAndPublish(studio: Studio) {
    const { page, t, expect, click, point, pause, openHelp } = studio;
    await openHelp();
    await page.mouse.wheel(0, 500);
    await pause(1200);
    await page.mouse.wheel(0, 900);
    await pause(1000);
    await click(
        page.getByRole("button", { name: t(`${WIZARD}.actions.publish`) })
    );
    await expect(
        page.getByRole("heading", { name: t(`${WIZARD}.success.title`) })
    ).toBeVisible();
    await point(640, 300);
    await pause(3000);
}

export const salesCampaign: Scenario = {
    name: "create-sales-campaign",
    description:
        'Create a "Sales" campaign end to end, opening Help on the wizard steps that have a tour, then publish it.',
    async run(studio) {
        await studio.openDashboard();
        await studio.pause(1200);
        await openWizardFromCampaignList(studio);
        await basics(studio);
        await salesGoal(studio);
        await france(studio);
        await budget(studio);
        await allProducts(studio);
        await percentageReward(studio);
        // Multi-level referral is optional: left as is.
        await studio.pause(900);
        await continueTo(studio, "validation");
        await reviewAndPublish(studio);
    },
};
