// campaigns-list: the status tabs and search filter the table, and a row opens the campaign's detail sheet.
import { lang, openFromSidebar } from "./nav.mjs";

const NAMES = {
    en: { list: "All campaigns", draft: "Draft", all: "All", search: "Search" },
    fr: {
        list: "Toutes les campagnes",
        draft: "Brouillon",
        all: "Toutes",
        search: "Rechercher",
    },
};

const CAMPAIGN = "Summer Referral Campaign";

export default async ({ page, step, expect }) => {
    const t = NAMES[await lang(page)];
    await openFromSidebar(page, "/campaigns/list");
    await expect(
        page.getByRole("heading", { name: t.list, level: 1 })
    ).toBeVisible();
    const rows = page
        .getByRole("table")
        .getByRole("rowgroup")
        .nth(1)
        .getByRole("row");
    await expect(rows.first()).toBeVisible();
    const all = await rows.count();
    await step("list");

    await page.getByRole("tab", { name: t.draft }).click();
    await expect(page.getByRole("tab", { name: t.draft })).toHaveAttribute(
        "aria-selected",
        "true"
    );
    await expect(rows.first()).toContainText(t.draft);
    for (const row of await rows.all())
        await expect(row).toContainText(t.draft);
    await step("draft-tab");

    await page.getByRole("tab", { name: t.all, exact: true }).click();
    await expect(rows).toHaveCount(all);
    await page.getByRole("textbox", { name: t.search }).fill("Summer");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(CAMPAIGN);
    await step("search");

    await rows
        .first()
        .getByRole("cell", { name: CAMPAIGN, exact: true })
        .click();
    await expect(page).toHaveURL(/[?&]campaign=camp_001/);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText(CAMPAIGN);
    await step("details-sheet");
};
