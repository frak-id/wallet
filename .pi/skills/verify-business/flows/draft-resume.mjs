// draft-resume: a draft's detail sheet → "Edit campaign" reopens the wizard with its saved values, and Continue walks it to Budget & schedule.
import { lang, openFromSidebar } from "./nav.mjs";

const DRAFT = "Draft Campaign - Registration Focus";

const NAMES = {
    en: {
        draft: "Draft",
        edit: "Edit campaign",
        basics: "Campaign basics",
        title: "Campaign title",
        continue: "Continue",
        steps: ["Goal", "Countries", "Budget and schedule"],
        weekly: "Per week",
        amount: "Budget amount",
    },
    fr: {
        draft: "Brouillon",
        edit: "Modifier la campagne",
        basics: "Informations de base",
        title: "Titre de la campagne",
        continue: "Continuer",
        steps: ["Objectif", "Pays", "Budget et calendrier"],
        weekly: "Par semaine",
        amount: "Montant du budget",
    },
};

export default async ({ page, step, expect }) => {
    const t = NAMES[await lang(page)];
    await openFromSidebar(page, "/campaigns/list");
    await page.getByRole("tab", { name: t.draft }).click();
    await page.getByRole("cell", { name: DRAFT, exact: true }).click();
    const sheet = page.getByRole("dialog", { name: DRAFT });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("link", { name: t.edit }).click();

    await expect(
        page.getByRole("heading", { name: t.basics, level: 1 })
    ).toBeVisible();
    await expect(page.getByRole("textbox", { name: t.title })).toHaveValue(
        DRAFT
    );
    await step("basics");

    for (const heading of t.steps) {
        await page.getByRole("button", { name: t.continue }).click();
        await expect(
            page.getByRole("heading", { name: heading, level: 1 })
        ).toBeVisible();
    }
    await expect(page).toHaveURL(/\/campaigns\/draft\/camp_003\/budget$/);
    await expect(page.getByRole("radio", { name: t.weekly })).toBeChecked();
    await expect(page.getByRole("spinbutton", { name: t.amount })).toHaveValue(
        "750"
    );
    await step("budget");
};
