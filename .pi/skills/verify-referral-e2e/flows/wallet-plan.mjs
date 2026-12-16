import { bodyText } from "../scripts/lib.mjs";

export const meta = {
    device: "Pixel 7",
    persona: "referrer",
    personaFromRun: true,
};

export default async function walletPlan(ctx) {
    const { page, store, AuthPage, step, observe, passkey } = ctx;
    if (passkey.isFreshCredential)
        throw new Error(
            `persona ${ctx.persona} has no wallet yet; run claim-code first or pass --persona`
        );
    const auth = new AuthPage(page);
    await auth.navigateToLogin();
    await auth.verifyLoginReady();
    await auth.clickLogin();
    await page.waitForURL(/\/wallet$/, { timeout: 30_000 });
    await page.waitForTimeout(5000);
    await step("home", page, { full: true });

    const viewAll = page.getByRole("link", { name: /view all/i });
    observe("historyVia", (await viewAll.count()) ? "View all" : "/history");
    if (await viewAll.count()) await viewAll.first().click();
    else await page.goto(`${store.wallet}/history`);
    await page.waitForURL(/\/history/);
    await page.waitForTimeout(4000);
    await step("history", page, { full: true });
    const text = await bodyText(page);
    observe("totalEarnings", text.match(/Total earnings\s*(\S+)/)?.[1] ?? null);

    const plans = page.getByRole("button", { name: /\d+ of \d+ payments/ });
    if (!(await plans.count()))
        throw new Error(
            `${ctx.persona}'s history on ${store.key} has no subscription plan item ("n of m payments")`
        );
    const label = await plans.first().innerText();
    observe("planItem", label.replace(/\s+/g, " "));
    await plans.first().click();
    await page.getByText("Subscription total").waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    await step("plan-detail");
    const detail = await bodyText(page);
    const money = (name) =>
        detail.match(new RegExp(`${name} \\+?(€\\S+)`))?.[1] ?? null;
    observe("plan", {
        total: money("Subscription total"),
        paid: money("Paid"),
        stillToCome: money("Still to come"),
        payments: detail.match(/\d+ of \d+ payments/g)?.at(-1),
    });
    await page.mouse.move(200, 600);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 800);
    await page.waitForTimeout(800);
    await step("plan-detail-bottom");
}
