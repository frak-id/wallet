import { sleep } from "../../measure-sdk-startup/scripts/harness.ts";

export const USER_AGENT =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

const BRANDS_PAGE = "https://frak.id/brands";
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const ENTITIES: Record<string, string> = {
    "&amp;": "&",
    "&#39;": "'",
    "&quot;": '"',
    "&gt;": ">",
    "&lt;": "<",
};

export type Listed = { slug: string; name: string; domain: string };
export type Brand = Listed & {
    /** Origin after redirects (a myshopify.com domain lands on the brand's own). */
    origin: string;
    page: "product" | "home";
    url: string;
    how: string;
    passwordProtected: boolean;
};
export type Discovered =
    | { ok: true; brand: Brand }
    | { ok: false; brand: Listed; reason: string };

const get = (url: string) =>
    fetch(url, {
        headers: { "user-agent": USER_AGENT, "accept-language": "fr-FR,fr" },
        signal: AbortSignal.timeout(20_000),
    });

/** Brand cards on frak.id/brands: an `<a href="/brands/<slug>">` whose texts hold the name and the domain. */
export async function listBrands(): Promise<Listed[]> {
    const res = await get(BRANDS_PAGE);
    if (!res.ok) throw new Error(`${BRANDS_PAGE}: HTTP ${res.status}`);
    const html = await res.text();
    const found = new Map<string, Listed>();
    for (const [, slug, inner] of html.matchAll(
        /<a [^>]*href="\/brands\/([^"/]+)"[^>]*>([\s\S]*?)<\/a>/g
    )) {
        const texts = [...inner.matchAll(/>([^<>]+)</g)]
            .map((m) =>
                m[1].replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? e).trim()
            )
            .filter(Boolean);
        const domain = texts.find((t) => DOMAIN.test(t));
        const name = texts.find((t) => t.length > 1 && t !== domain);
        if (domain && !found.has(slug))
            found.set(slug, { slug, name: name ?? slug, domain });
    }
    if (!found.size) throw new Error(`${BRANDS_PAGE}: no brand card parsed`);
    return [...found.values()];
}

const PRODUCT_PATH = [/^\/(produit|product|products)\/[^/]+/];
// `/<category>/<id>-<slug>`; CMS pages (`/content/<id>-<slug>`) have the same shape.
const isPrestaShopProduct = (path: string) => {
    const segments = path.split("/").filter((s) => s && !/^[a-z]{2}$/.test(s));
    return (
        segments.length >= 2 &&
        !segments.includes("content") &&
        /^\d+(-\d+)?-.+?(\.html)?$/.test(segments.at(-1) ?? "")
    );
};

function productLink(html: string, base: URL): string | undefined {
    const links = [...html.matchAll(/href="([^"#]+)"/g)]
        .map((m) => URL.canParse(m[1], base) && new URL(m[1], base))
        .filter(
            (u): u is URL =>
                !!u &&
                u.hostname.replace(/^www\./, "") ===
                    base.hostname.replace(/^www\./, "")
        );
    const hit =
        links.find((u) => PRODUCT_PATH.some((re) => re.test(u.pathname))) ??
        links.find((u) => isPrestaShopProduct(u.pathname));
    return hit && `${hit.origin}${hit.pathname}`;
}

async function getJson<T>(url: string): Promise<T | undefined> {
    let res = await get(url).catch(() => null);
    if (res?.status === 429) {
        const wait = Number(res.headers.get("retry-after")) || 5;
        await sleep(Math.min(wait, 65) * 1000);
        res = await get(url).catch(() => null);
    }
    if (!res?.ok || !res.headers.get("content-type")?.includes("json")) return;
    return (await res.json().catch(() => undefined)) as T | undefined;
}

type ShopifyProduct = {
    handle: string;
    title: string;
    variants: { available: boolean }[];
};

/** Skips gift cards, whose page is often not the shop's product template. */
async function shopifyProduct(origin: string): Promise<string | undefined> {
    const data = await getJson<{ products?: ShopifyProduct[] }>(
        `${origin}/products.json?limit=20`
    );
    const products = data?.products ?? [];
    const pick =
        products.find(
            (p) =>
                p.variants.some((v) => v.available) &&
                !/carte[- ]cadeau|gift[- ]?card/i.test(`${p.handle} ${p.title}`)
        ) ?? products[0];
    return pick && `${origin}/products/${pick.handle}`;
}

async function wooCommerceProduct(origin: string): Promise<string | undefined> {
    const products = await getJson<{ permalink?: string }[]>(
        `${origin}/wp-json/wc/store/v1/products?per_page=1`
    );
    return products?.[0]?.permalink;
}

export async function discover(
    listed: Listed,
    productUrl?: string
): Promise<Discovered> {
    try {
        if (productUrl)
            return {
                ok: true,
                brand: {
                    ...listed,
                    origin: new URL(productUrl).origin,
                    page: "product",
                    url: productUrl,
                    how: "--product",
                    passwordProtected: false,
                },
            };
        const home = await get(`https://${listed.domain}/`);
        if (!home.ok) throw new Error(`home page: HTTP ${home.status}`);
        const homeUrl = new URL(home.url);
        const base = {
            ...listed,
            origin: homeUrl.origin,
            passwordProtected: homeUrl.pathname === "/password",
        };
        const asHome = (how: string): Discovered => ({
            ok: true,
            brand: { ...base, page: "home", url: home.url, how },
        });
        if (base.passwordProtected)
            return asHome("password-protected storefront");
        const html = await home.text();
        const strategies: [
            string,
            () => Promise<string | undefined> | string | undefined,
        ][] = [
            ["Shopify /products.json", () => shopifyProduct(base.origin)],
            ["WooCommerce store API", () => wooCommerceProduct(base.origin)],
            ["link on the home page", () => productLink(html, homeUrl)],
        ];
        for (const [how, find] of strategies) {
            const url = await find();
            if (url)
                return {
                    ok: true,
                    brand: { ...base, page: "product", url, how },
                };
        }
        return asHome("no product page found, using the home page");
    } catch (e) {
        return { ok: false, brand: listed, reason: (e as Error).message };
    }
}
