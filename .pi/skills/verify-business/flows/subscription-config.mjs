// subscription-config: the campaigns list opens the live subscription campaign camp_009, whose "Configuration" tab names the plan's trigger, progression, end, counted payments and expiry; the window grows to fit the sheet so one shot holds it all.
import { lang, openFromSidebar } from "./nav.mjs";

const NAMES = {
    en: {
        list: "All campaigns",
        config: "Configuration",
        trigger: "A customer starts a Recharge subscription",
        first: "At the first payment",
        next: "Each renewal",
        end: "At payment 12",
        expiry: "60 days without a payment",
        referralOnly: "Referred customers only",
        minimum: /^First payment amount .* 20\s€$/,
        lockup: "14 days after each payment",
    },
    fr: {
        list: "Toutes les campagnes",
        config: "Configuration",
        trigger: "Un client souscrit un abonnement Recharge",
        first: "Au premier paiement",
        next: "Chaque renouvellement",
        end: "Au paiement 12",
        expiry: "60 jours sans paiement",
        referralOnly: "Clients parrainés uniquement",
        minimum: /^Montant du premier paiement .* 20\s€$/,
        lockup: "14 jours après chaque paiement",
    },
};
const CAMPAIGN = "Coffee Club Subscriptions";

export default async ({ page, step, expect }) => {
    const t = NAMES[await lang(page)];
    await openFromSidebar(page, "/campaigns/list");
    await expect(
        page.getByRole("heading", { name: t.list, level: 1 })
    ).toBeVisible();
    await page.getByRole("cell", { name: CAMPAIGN, exact: true }).click();
    await expect(page).toHaveURL(/[?&]campaign=camp_009/);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(CAMPAIGN);

    const tab = dialog.getByRole("tab", { name: t.config });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    for (const text of [t.trigger, t.first, t.next, t.end, t.expiry]) {
        await expect(dialog.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(
        dialog.getByText(t.referralOnly, { exact: true })
    ).toBeVisible();
    await expect(dialog.getByText(t.minimum)).toBeVisible();
    await expect(dialog.getByText(t.lockup, { exact: true })).toBeVisible();

    const height = await dialog.evaluate((el) =>
        Math.max(
            el.scrollHeight,
            ...[...el.querySelectorAll("*")]
                .filter((node) => node.scrollHeight > node.clientHeight + 4)
                .map((node) => node.scrollHeight + 200)
        )
    );
    const { width } = page.viewportSize();
    await page.setViewportSize({ width, height: Math.max(900, height) });
    await expect(dialog.getByText(t.lockup, { exact: true })).toBeInViewport();
    await step("config-tab");
};
