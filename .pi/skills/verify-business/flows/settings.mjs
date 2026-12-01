// settings: the header's demo badge (account menu below 768px) opens Settings, and choosing the other language re-renders the app in it.
import { lang } from "./nav.mjs";

const NAMES = {
    en: { badge: "demo", heading: "Settings", radio: "English" },
    fr: { badge: "démo", heading: "Paramètres", radio: "Français" },
};

export default async ({ page, step, expect }) => {
    const from = await lang(page);
    const to = from === "fr" ? "en" : "fr";
    const t = NAMES[from];
    const banner = page.getByRole("banner");
    await banner.waitFor();
    const badge = banner.getByRole("link", { name: t.badge });
    if (await badge.isVisible()) await badge.click();
    else {
        await banner.getByRole("button", { name: "E-Commerce Store" }).click();
        await page
            .getByRole("dialog")
            .getByRole("link", { name: t.heading })
            .click();
    }
    await expect(page).toHaveURL(/\/settings$/);
    await expect(
        page.getByRole("heading", { name: t.heading, level: 1 })
    ).toBeVisible();
    await expect(page.getByRole("radio", { name: "EUR" })).toBeChecked();
    await expect(page.getByRole("radio", { name: t.radio })).toBeChecked();
    await step("settings");

    await page.getByRole("radio", { name: NAMES[to].radio }).click();
    await expect(
        page.getByRole("heading", { name: NAMES[to].heading, level: 1 })
    ).toBeVisible();
    await expect(
        page.getByRole("radio", { name: NAMES[to].radio })
    ).toBeChecked();
    await step(`settings-${to}`);
};
