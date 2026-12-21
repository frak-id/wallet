import { bodyText, unlockStore } from "../scripts/lib.mjs";

export const meta = {
    device: "Desktop Chrome",
    persona: "referee",
    unlocksStore: true,
};

/** Posts /cart/add.js itself: the theme's add-to-cart button is flaky on this store. */
async function addPlanToCart(page, store) {
    const { label, id } = store.sellingPlan;
    const added = await page.evaluate(
        async ({ handle, label }) => {
            const product = await (
                await fetch(`/products/${handle}.js`)
            ).json();
            const plan = product.selling_plan_groups
                .flatMap((g) => g.selling_plans)
                .find((p) => p.name === label);
            const variant = product.variants.find((v) => v.available);
            if (!plan || !variant)
                return {
                    error: `plan "${label}" or an available variant is missing from /products/${handle}.js`,
                };
            const response = await fetch("/cart/add.js", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: variant.id,
                    quantity: 1,
                    selling_plan: plan.id,
                }),
            });
            return { status: response.status, planId: plan.id };
        },
        { handle: store.productHandle, label }
    );
    if (added.error) throw new Error(added.error);
    if (added.planId !== id)
        throw new Error(
            `selling plan "${label}" is ${added.planId} on the store, stores.json says ${id}; update stores.json`
        );
    if (added.status !== 200)
        throw new Error(`/cart/add.js answered ${added.status}`);
    const cart = await page.evaluate(() =>
        fetch("/cart.js").then((r) => r.json())
    );
    const line = cart.items.find(
        (item) => item.selling_plan_allocation?.selling_plan.name === label
    );
    if (!line)
        throw new Error(
            `the cart has no line on the "${label}" plan, so checkout would be a one-time order`
        );
    return {
        planId: added.planId,
        price: line.final_line_price,
        currency: cart.currency,
    };
}

async function payWithTestGateway(page, email) {
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page
        .getByRole("textbox", { name: "First name (optional)" })
        .fill("E2E");
    await page.getByRole("textbox", { name: "Last name" }).fill("Referee");
    await page
        .getByRole("combobox", { name: "Address" })
        .fill("1600 Pennsylvania Avenue NW");
    await page.keyboard.press("Escape");
    await page.getByRole("textbox", { name: "City" }).fill("Washington");
    await page.getByRole("combobox", { name: "State" }).selectOption("DC");
    await page.getByRole("textbox", { name: "ZIP code" }).fill("20500");
    await page.waitForTimeout(3000);
    await page
        .frameLocator('iframe[title*="Card number"]')
        .locator("input:visible")
        .first()
        .click();
    for (const value of ["1", "1230", "123"]) {
        await page.keyboard.type(value, { delay: 60 });
        await page.keyboard.press("Tab");
        await page.waitForTimeout(400);
    }
    await page.waitForTimeout(2000);
}

/** A thank-you URL opens only in the session that paid, so its link is read here and thankYouUrl cannot be replayed. */
async function readThankYou(ctx) {
    const { page, store, step, record, observe } = ctx;
    observe("thankYouUrl", page.url());
    await page.getByText(/Confirmation\s*#/).waitFor({ timeout: 30_000 });
    const confirmation = (await bodyText(page)).match(
        /Confirmation\s*#\s*([A-Z0-9]+)/
    )?.[1];
    if (!confirmation)
        throw new Error("the thank-you page shows no confirmation number");
    observe("confirmation", confirmation);
    const share = page.getByRole("link", { name: /share/i }).first();
    await share.waitFor({ timeout: 30_000 });
    await step("thank-you");

    const href = await share.getAttribute("href");
    record("sharingLink", href);
    const currency = new URL(href).searchParams.get("currency");
    observe("sharingLinkCurrency", currency);
    if (currency !== store.currency)
        throw new Error(
            `the thank-you card's /sharing link carries currency=${currency}, want ${store.currency}`
        );
}

export default async function checkout(ctx) {
    const { page, store, step, observe } = ctx;
    await unlockStore(ctx);
    const entry =
        ctx.from?.created.shareLinks.at(-1) ??
        `${store.url}/products/${store.productHandle}`;
    await page.goto(entry, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!window.FrakSetup?.client, null, {
        timeout: 30_000,
    });
    await page.waitForTimeout(6000);
    observe("entry", entry);
    await step("landing");

    observe("cartLine", await addPlanToCart(page, store));
    await page.goto(`${store.url}/cart`, { waitUntil: "domcontentloaded" });
    await step("cart");
    await page.locator("#checkout").click();
    await page.waitForURL(/checkouts/, { timeout: 30_000 });
    await page.waitForTimeout(6000);

    const email = `e2e-${store.key}+${Date.now()}@example.com`;
    observe("email", email);
    await payWithTestGateway(page, email);
    await step("checkout-filled");
    await page.getByRole("button", { name: /^Pay now/ }).click();
    // Ledger the order before reading the page: a throw after Pay now must not leave a placed dev order unrecorded.
    const placed = await page
        .waitForURL(/thank[-_]you|orders\//, { timeout: 90_000 })
        .then(
            () => true,
            () => false
        );
    ctx.record(
        "order",
        placed
            ? email
            : `${email} (unconfirmed: no thank-you page after Pay now, check the store admin)`
    );
    if (!placed)
        throw new Error(
            `no thank-you page within 90 s of Pay now; the order may exist, search the store admin for ${email}`
        );
    await readThankYou(ctx);
}
