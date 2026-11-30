// settings: the header's demo badge opens Settings, and choosing the other language re-renders the app in it.
import { lang } from "./nav.mjs";

const NAMES = {
    en: { badge: "demo", heading: "Settings", radio: "English" },
    fr: { badge: "démo", heading: "Paramètres", radio: "Français" },
};

export default async ({ page, step, expect }) => {
    const from = await lang(page);
    const to = from === "fr" ? "en" : "fr";
    const t = NAMES[from];
    await page.getByRole("banner").getByRole("link", { name: t.badge }).click();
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
