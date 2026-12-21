import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const WALLET_ORIGIN = "https://wallet-dev.frak.id";
const SYMBOLS = { usd: "$", eur: "€", gbp: "£" };
const HERE = dirname(fileURLToPath(import.meta.url));

export const refusal = (message) =>
    Object.assign(new Error(message), { refusal: true });

export const personaFile = (dir, store, persona) =>
    join(dir, `e2e-${store}-${persona}.json`);

export function personaNames(dir, store) {
    const prefix = `e2e-${store}-`;
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
        .filter((f) => f.startsWith(prefix) && f.endsWith(".json"))
        .map((f) => f.slice(prefix.length, -5));
}

export function loadStore(name) {
    const stores = JSON.parse(
        readFileSync(join(HERE, "../stores.json"), "utf8")
    );
    const store = stores[name];
    if (!store)
        throw refusal(
            `unknown store "${name}"; stores.json allows: ${Object.keys(stores).join(", ")}`
        );
    if (store.wallet !== WALLET_ORIGIN)
        throw refusal(
            `store ${name}: wallet must be ${WALLET_ORIGIN}, got ${store.wallet}`
        );
    if (!store.domain.endsWith(".myshopify.com"))
        throw refusal(
            `store ${name}: ${store.domain} is not a myshopify.com domain`
        );
    if (!SYMBOLS[store.currency])
        throw refusal(
            `store ${name}: currency ${store.currency} has no symbol in lib.mjs`
        );
    return {
        ...store,
        key: name,
        url: `https://${store.domain}`,
        symbol: SYMBOLS[store.currency],
    };
}

export async function unlockStore({ page, store }) {
    const password = process.env.FRAK_E2E_STORE_PASSWORD;
    if (!password)
        throw refusal(
            "FRAK_E2E_STORE_PASSWORD is not set (frak-dev-05: the storefront password)"
        );
    await page.goto(`${store.url}/password`, { waitUntil: "domcontentloaded" });
    if (!page.url().includes("/password")) return;
    const field = page.locator('input[type="password"]');
    await field.fill(password);
    await Promise.all([
        page.waitForURL((u) => !u.pathname.startsWith("/password"), {
            timeout: 20_000,
        }),
        field.press("Enter"),
    ]);
}

export async function listenerFrame(page, timeout = 30_000) {
    const find = () => page.frames().find((f) => f.url().includes("/listener"));
    for (const deadline = Date.now() + timeout; !find(); ) {
        if (Date.now() > deadline)
            throw new Error("the listener iframe never appeared");
        await page.waitForTimeout(250);
    }
    return find();
}

export async function bodyText(target) {
    return (await target.locator("body").innerText()).replace(/\s+/g, " ");
}

/** Reward amounts in a page's text, whitespace-joined the way the listener renders them ("Up to $ 32 .00" -> "$32.00"). */
export function amountsIn(text) {
    const flat = text
        .replace(/\s+/g, " ")
        .replace(/([$€£]) (?=\d)/g, "$1")
        .replace(/(\d) (?=[.,]\d)/g, "$1")
        .replace(/(\d) (?=[$€£])/g, "$1");
    return (flat.match(/[$€£]\d[\d.,]*|\d[\d.,]*[$€£]/g) ?? []).map((a) =>
        a.replace(/[.,]+$/, "")
    );
}

export function assertCurrency(ctx, where, text) {
    const found = amountsIn(text);
    if (!found.length)
        throw new Error(`${where}: no reward amount in the page text`);
    if (found.some((a) => !a.includes(ctx.store.symbol)))
        throw new Error(
            `${where}: expected ${ctx.store.currency} (${ctx.store.symbol}), page shows ${found.join(" ")}`
        );
    ctx.observe(where, found);
    return found;
}

/** The six-character code the /install page prints letter by letter ("D N J X G A"). */
export async function readInstallCode(install) {
    await install
        .getByRole("button", { name: /copy the code/i })
        .waitFor({ timeout: 30_000 });
    const match = (await bodyText(install)).match(
        /(?:^|\s)((?:[A-Z0-9] ){5}[A-Z0-9])(?=\s|$)/
    );
    if (!match) throw new Error("no reward code on the /install page");
    return match[1].replaceAll(" ", "");
}

async function takeInstallCode(ctx, install) {
    await install.waitForURL(/\/install/, { timeout: 20_000 });
    const code = await readInstallCode(install);
    assertCurrency(ctx, "installPage", await bodyText(install));
    ctx.record("rewardCode", code);
    await ctx.step("install", install);
    return code;
}

export async function collectFromDialog(ctx, frame) {
    const popup = ctx.context.waitForEvent("page", { timeout: 15_000 });
    await frame.getByRole("button", { name: /collect my rewards/i }).click();
    return takeInstallCode(ctx, await popup);
}

export async function collectRewardCode(ctx, link) {
    const { page, context, step, record } = ctx;
    if (
        new URL(link).origin !== WALLET_ORIGIN ||
        new URL(link).pathname !== "/sharing"
    )
        throw new Error(`not a ${WALLET_ORIGIN}/sharing link: ${link}`);
    await page.goto(link, { waitUntil: "commit" });
    await page.getByText(/up to/i).first().waitFor({ timeout: 30_000 });
    assertCurrency(ctx, "sharingPage", await bodyText(page));
    await step("sharing");
    await page
        .getByRole("button", { name: /copy|share/i })
        .first()
        .click();
    const copied = await page
        .evaluate(() => navigator.clipboard.readText())
        .catch(() => "");
    if (copied.includes("fCtx=")) record("shareLink", copied);
    const collect = page
        .getByRole("button", { name: /collect|reward/i })
        .first();
    await collect.waitFor({ timeout: 15_000 });
    await step("after-copy");
    const popup = context
        .waitForEvent("page", { timeout: 10_000 })
        .catch(() => null);
    await collect.click();
    return takeInstallCode(ctx, (await popup) ?? page);
}
