// campaign-wizard: from the sidebar's campaign list, "Create campaign" opens basics, a title enables Continue, and Continue reaches Goals.
import { lang, openFromSidebar } from "./nav.mjs";

const NAMES = {
    en: {
        list: "All campaigns",
        create: "Create campaign",
        basics: "Campaign basics",
        continue: "Continue",
        title: "Campaign title",
        goal: "Goal",
        firstDone: (title) => `Step 1: ${title}, completed`,
    },
    fr: {
        list: "Toutes les campagnes",
        create: "Créer une campagne",
        basics: "Informations de base",
        continue: "Continuer",
        title: "Titre de la campagne",
        goal: "Objectif",
        firstDone: (title) => `Étape 1 : ${title}, terminée`,
    },
};

export default async ({ page, step, expect }) => {
    const t = NAMES[await lang(page)];
    await openFromSidebar(page, "/campaigns/list");
    await expect(
        page.getByRole("heading", { name: t.list, level: 1 })
    ).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: t.create }).click();

    await expect(
        page.getByRole("heading", { name: t.basics, level: 1 })
    ).toBeVisible();
    const next = page.getByRole("button", { name: t.continue });
    await expect(next).toBeDisabled();
    await page.getByRole("textbox", { name: t.title }).fill("Verify wizard");
    await expect(next).toBeEnabled();
    await step("basics-filled");

    await next.click();
    await expect(page).toHaveURL(/\/campaigns\/draft\/[^/]+\/goals$/);
    await expect(
        page.getByRole("heading", { name: t.goal, level: 1 })
    ).toBeVisible();
    await expect(
        page.getByRole("listitem", { name: t.firstDone(t.basics) })
    ).toBeVisible();
    await step("goals");
};
