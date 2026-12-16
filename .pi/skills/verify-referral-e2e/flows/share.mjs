import {
    assertCurrency,
    bodyText,
    collectFromDialog,
    listenerFrame,
    unlockStore,
} from "../scripts/lib.mjs";

export const meta = {
    device: "Desktop Chrome",
    persona: "referrer",
    unlocksStore: true,
};

export default async function share(ctx) {
    const { page, store, step, record } = ctx;
    await unlockStore(ctx);
    await page.goto(`${store.url}/products/${store.productHandle}`, {
        waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(() => !!window.FrakSetup?.client, null, {
        timeout: 30_000,
    });
    const button = page.locator("frak-button-share button").first();
    await button.scrollIntoViewIfNeeded();
    await button.waitFor({ timeout: 30_000 });
    await step("button");

    await button.click();
    const frame = await listenerFrame(page);
    const copy = frame.getByRole("button", { name: /copy link/i });
    await copy.waitFor({ timeout: 30_000 });
    assertCurrency(ctx, "shareDialog", await bodyText(frame));
    await step("dialog", frame);

    await copy.click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    if (!link.startsWith(store.url) || !link.includes("fCtx="))
        throw new Error(
            `"Copy link" did not copy a ${store.url} share link with fCtx: ${link}`
        );
    record("shareLink", link);
    await step("after-copy", frame);

    await collectFromDialog(ctx, frame);
}
