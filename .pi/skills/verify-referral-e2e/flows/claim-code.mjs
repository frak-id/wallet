import { collectRewardCode } from "../scripts/lib.mjs";

export const meta = { device: "Pixel 7", persona: "new" };

async function codeToClaim(ctx) {
    const { from } = ctx;
    const known = from?.created.rewardCodes.at(-1);
    if (known) return known;
    const link = from?.created.sharingLinks.at(-1);
    if (!link)
        throw new Error(
            "needs --from <run with a reward code or a /sharing link>"
        );
    return collectRewardCode(ctx, link);
}

export default async function claimCode(ctx) {
    const { page, store, passkey, AuthPage, step, record, observe } = ctx;
    if (!ctx.freshPersona)
        throw new Error(
            `persona ${ctx.persona} already has a passkey; claim-code registers a new wallet, so give it a persona with no file`
        );
    const code = await codeToClaim(ctx);
    observe("code", code);

    await page.goto(`${store.wallet}/register`, {
        waitUntil: "domcontentloaded",
    });
    await page.getByRole("button", { name: /I have a reward code/i }).click();
    await page.getByRole("textbox", { name: "Reward code" }).click();
    await page.keyboard.type(code, { delay: 80 });
    await step("code-typed");
    await page.getByRole("button", { name: /validate the code/i }).click();
    const found = page.getByRole("dialog", {
        name: /referral link has been found/i,
    });
    await found.waitFor({ timeout: 30_000 });
    observe("merchantLine", (await found.innerText()).split("\n").at(-1));
    await step("code-found");

    await page.keyboard.press("Escape");
    await page
        .waitForURL(/\/register/, { timeout: 5000 })
        .catch(() => page.mouse.click(200, 150));
    await page.waitForURL(/\/register/, { timeout: 20_000 });
    const auth = new AuthPage(page);
    await auth.clickRegisterSkippingEmail();
    await auth.completeOnboarding();
    await page.waitForURL(/\/wallet/, { timeout: 30_000 });
    await page.waitForTimeout(6000);
    await step("wallet-home");

    const address = await page.evaluate(
        () =>
            JSON.parse(localStorage.getItem("frak_session_store") ?? "{}")
                ?.state?.session?.address
    );
    if (!address)
        throw new Error("registered, but the wallet session has no address");
    record("walletAddress", address);
    observe("passkeyFile", passkey.authenticatorFile);
}
