import { describe, expect, it, vi } from "vitest";
import type { AuthenticatedContext } from "../types/context";
import type { I18nCustomizations } from "./metafields";
import {
    buildMetafieldValue,
    ensureFrakI18nMetaobject,
    FRAK_I18N_FIELDS,
    type FrakI18nFieldTranslationState,
    frakI18nSeedsToRelocalize,
    getAmbassadorPageMetafield,
    missingFrakI18nTranslations,
    parseI18nMetafield,
    polishAppearance,
    registerFrakI18nTranslations,
    stripEmptyEntries,
    writeAmbassadorPageMetafield,
} from "./metafields";
import { shopInfo } from "./shop";

vi.mock("./shop", () => ({
    shopInfo: vi.fn().mockResolvedValue({ id: "gid://shopify/Shop/1" }),
}));

describe("parseI18nMetafield", () => {
    it("returns defaults when value is null", () => {
        expect(parseI18nMetafield(null)).toEqual({ fr: {}, en: {} });
    });

    it("parses flat structure as english-only", () => {
        const flat = { "modal.title": "Hello", "modal.body": "World" };
        const result = parseI18nMetafield(flat);
        expect(result.en).toEqual(flat);
        expect(result.fr).toEqual({});
    });

    it("parses multi-language structure as-is", () => {
        const multi = {
            en: { "modal.title": "Hello" },
            fr: { "modal.title": "Bonjour" },
        };
        const result = parseI18nMetafield(multi);
        expect(result).toEqual(multi);
    });

    it("treats object with only en as multi-language", () => {
        const value = { en: { "modal.title": "Hello" } };
        const result = parseI18nMetafield(value);
        expect(result.en).toEqual({ "modal.title": "Hello" });
        expect(result.fr).toBeUndefined();
    });

    it("treats object with only fr as multi-language", () => {
        const value = { fr: { "modal.title": "Bonjour" } };
        const result = parseI18nMetafield(value);
        expect(result.fr).toEqual({ "modal.title": "Bonjour" });
        expect(result.en).toBeUndefined();
    });

    it("handles empty object as flat structure → defaults to en", () => {
        const result = parseI18nMetafield({});
        expect(result.en).toEqual({});
        expect(result.fr).toEqual({});
    });
});

describe("buildMetafieldValue", () => {
    it("returns both languages when both have data", () => {
        const customizations: I18nCustomizations = {
            en: { title: "Hello" },
            fr: { title: "Bonjour" },
        };
        const result = buildMetafieldValue(customizations, {
            hasFrenchData: true,
            hasEnglishData: true,
        });
        expect(result).toEqual({
            en: { title: "Hello" },
            fr: { title: "Bonjour" },
        });
    });

    it("returns flat english when only english has data", () => {
        const customizations: I18nCustomizations = {
            en: { title: "Hello" },
            fr: {},
        };
        const result = buildMetafieldValue(customizations, {
            hasFrenchData: false,
            hasEnglishData: true,
        });
        expect(result).toEqual({ title: "Hello" });
    });

    it("returns flat french when only french has data", () => {
        const customizations: I18nCustomizations = {
            en: {},
            fr: { title: "Bonjour" },
        };
        const result = buildMetafieldValue(customizations, {
            hasFrenchData: true,
            hasEnglishData: false,
        });
        expect(result).toEqual({ title: "Bonjour" });
    });

    it("returns empty object when neither has data", () => {
        const customizations: I18nCustomizations = { en: {}, fr: {} };
        const result = buildMetafieldValue(customizations, {
            hasFrenchData: false,
            hasEnglishData: false,
        });
        expect(result).toEqual({});
    });
});

describe("stripEmptyEntries", () => {
    it("returns empty object when input is undefined", () => {
        expect(stripEmptyEntries(undefined)).toEqual({});
    });

    it("returns empty object when input has no keys", () => {
        expect(stripEmptyEntries({})).toEqual({});
    });

    it("drops keys with empty-string values", () => {
        expect(
            stripEmptyEntries({
                "modal.title": "Hello",
                "modal.body": "",
                "modal.cta": "Click",
            })
        ).toEqual({
            "modal.title": "Hello",
            "modal.cta": "Click",
        });
    });

    it("returns empty object when every value is empty", () => {
        expect(
            stripEmptyEntries({
                "modal.title": "",
                "modal.body": "",
            })
        ).toEqual({});
    });

    it("keeps whitespace-only values (still considered an explicit override)", () => {
        expect(stripEmptyEntries({ "modal.title": " " })).toEqual({
            "modal.title": " ",
        });
    });
});

describe("polishAppearance", () => {
    it("returns appearance when logoUrl is present", () => {
        const appearance = { logoUrl: "https://example.com/logo.png" };
        expect(polishAppearance(appearance)).toEqual(appearance);
    });

    it("returns null when logoUrl is empty string", () => {
        expect(polishAppearance({ logoUrl: "" })).toBeNull();
    });

    it("returns null when logoUrl is undefined", () => {
        expect(polishAppearance({})).toBeNull();
    });
});

describe("registerFrakI18nTranslations", () => {
    const translations = [
        { key: "modal.title", value: "Bonjour", digest: "d" },
    ];
    const register = (ctx: AuthenticatedContext, list: typeof translations) =>
        registerFrakI18nTranslations(ctx, "gid://entry", "fr", list);

    function mockContext(
        userErrors: Array<{ message: string; code?: string }>
    ): AuthenticatedContext {
        const graphql = vi.fn().mockResolvedValue({
            json: async () => ({
                data: { translationsRegister: { userErrors } },
            }),
        });
        return { admin: { graphql } } as unknown as AuthenticatedContext;
    }

    it("treats an all-INVALID_LOCALE_FOR_SHOP rejection as success", async () => {
        const ctx = mockContext([
            {
                message: "locale isn't available",
                code: "INVALID_LOCALE_FOR_SHOP",
            },
        ]);
        expect(await register(ctx, translations)).toBe(true);
    });

    it("fails when a real error is mixed in", async () => {
        const ctx = mockContext([
            {
                message: "locale isn't available",
                code: "INVALID_LOCALE_FOR_SHOP",
            },
            { message: "something else", code: "INVALID_VALUE" },
        ]);
        expect(await register(ctx, translations)).toBe(false);
    });

    it("fails on a non-locale error", async () => {
        const ctx = mockContext([
            { message: "something else", code: "INVALID_VALUE" },
        ]);
        expect(await register(ctx, translations)).toBe(false);
    });

    it("succeeds when there are no user errors", async () => {
        const ctx = mockContext([]);
        expect(await register(ctx, translations)).toBe(true);
    });

    it("no-ops (success) when there are no translations to register", async () => {
        const graphql = vi.fn();
        const ctx = { admin: { graphql } } as unknown as AuthenticatedContext;
        expect(await register(ctx, [])).toBe(true);
        expect(graphql).not.toHaveBeenCalled();
    });
});

const seeded = (lang: "en" | "fr") =>
    new Map(
        FRAK_I18N_FIELDS.flatMap((f) => {
            const value = f.defaults[lang];
            return value ? [[f.key, value] as const] : [];
        })
    );

function translationState(
    sourceLang: string,
    valueByKey: Map<string, string>
): FrakI18nFieldTranslationState {
    return {
        sourceLang,
        valueByKey,
        digestByKey: new Map([...valueByKey.keys()].map((k) => [k, `d-${k}`])),
        translatedKeys: { en: new Set(), fr: new Set() },
    };
}

describe("frakI18nSeedsToRelocalize", () => {
    it("rewrites the English seeds in French on a French-default shop", () => {
        const fields = frakI18nSeedsToRelocalize(
            translationState("fr", seeded("en"))
        );
        expect(Object.fromEntries(fields.map((f) => [f.key, f.value]))).toEqual(
            Object.fromEntries(seeded("fr"))
        );
    });

    it("keeps a value the merchant edited", () => {
        const values = seeded("en");
        values.set("button_share_text", "Partagez !");
        const keys = frakI18nSeedsToRelocalize(
            translationState("fr", values)
        ).map((f) => f.key);
        expect(keys).not.toContain("button_share_text");
        expect(keys).toContain("banner_referral_title");
    });

    it("leaves English-default and unbundled-language shops alone", () => {
        expect(
            frakI18nSeedsToRelocalize(translationState("en", seeded("en")))
        ).toEqual([]);
        expect(
            frakI18nSeedsToRelocalize(translationState("de", seeded("en")))
        ).toEqual([]);
    });
});

describe("missingFrakI18nTranslations", () => {
    it("never registers the shop's default language as a translation", () => {
        expect(
            missingFrakI18nTranslations(
                translationState("fr", seeded("fr")),
                "fr"
            )
        ).toEqual([]);
    });

    it("registers English on a French-default shop, skipping existing ones", () => {
        const state = translationState("fr", seeded("fr"));
        state.translatedKeys.en.add("banner_referral_cta");
        const missing = missingFrakI18nTranslations(state, "en");
        expect(missing).toContainEqual({
            key: "button_share_text",
            value: "Share and earn!",
            digest: "d-button_share_text",
        });
        expect(missing.map((t) => t.key)).not.toContain("banner_referral_cta");
    });
});

describe("ensureFrakI18nMetaobject", () => {
    it("puts a French-default shop's entry in French", async () => {
        vi.mocked(shopInfo).mockResolvedValueOnce({
            normalizedDomain: "fr-default.myshopify.com",
        } as Awaited<ReturnType<typeof shopInfo>>);
        let values = seeded("en");
        const calls: Array<{ query: string; variables: unknown }> = [];
        const content = () =>
            [...values].map(([key, value]) => ({
                key,
                value,
                digest: `d-${value}`,
                locale: "fr",
            }));
        const graphql = vi.fn(
            async (query: string, { variables }: { variables: unknown }) => {
                calls.push({ query, variables });
                let data: unknown = {};
                if (query.includes("ReadFrakI18nState"))
                    data = {
                        metaobjectDefinitionByType: { id: "gid://def" },
                        metaobjectByHandle: { id: "gid://entry" },
                    };
                if (query.includes("ReadFrakI18nFieldTranslationState"))
                    data = {
                        translatableResourcesByIds: {
                            nodes: [
                                {
                                    translatableContent: content(),
                                    en: [],
                                    fr: [],
                                },
                            ],
                        },
                    };
                if (query.includes("RelocalizeFrakI18nEntry")) {
                    values = seeded("fr");
                    data = { metaobjectUpdate: { userErrors: [] } };
                }
                if (query.includes("RegisterFrakI18nTranslations"))
                    data = { translationsRegister: { userErrors: [] } };
                return { json: async () => ({ data }) };
            }
        );
        const ctx = { admin: { graphql } } as unknown as AuthenticatedContext;

        await ensureFrakI18nMetaobject(ctx);

        expect(Object.fromEntries(values)).toEqual(
            Object.fromEntries(seeded("fr"))
        );
        const registered = calls
            .filter((c) => c.query.includes("RegisterFrakI18nTranslations"))
            .map(
                (c) =>
                    c.variables as {
                        translations: Array<{
                            locale: string;
                            translatableContentDigest: string;
                        }>;
                    }
            );
        expect(registered).toHaveLength(1);
        expect(registered[0].translations.every((t) => t.locale === "en")).toBe(
            true
        );
        const digests = registered[0].translations.map(
            (t) => t.translatableContentDigest
        );
        expect(digests).toContain("d-Partage et gagne !");
        expect(digests).not.toContain("d-Share and earn!");
    });
});

describe("ambassador page metafield", () => {
    it("writes the v2 record as JSON under frak.ambassador_page", async () => {
        const graphql = vi.fn().mockResolvedValue({
            json: async () => ({
                data: { metafieldsSet: { userErrors: [] } },
            }),
        });
        const ctx = { admin: { graphql } } as unknown as AuthenticatedContext;

        const result = await writeAmbassadorPageMetafield(ctx, {
            v: 2,
            published: true,
            publishedAt: "2026-10-03T00:00:00.000Z",
        });

        expect(result.success).toBe(true);
        expect(graphql.mock.calls[0][1]).toEqual({
            variables: {
                metafields: [
                    {
                        namespace: "frak",
                        key: "ambassador_page",
                        type: "json",
                        value: '{"v":2,"published":true,"publishedAt":"2026-10-03T00:00:00.000Z"}',
                        ownerId: "gid://shopify/Shop/1",
                    },
                ],
            },
        });
    });

    it("reads a v1 record back as stored", async () => {
        const graphql = vi.fn().mockResolvedValue({
            json: async () => ({
                data: {
                    shop: {
                        metafield: {
                            value: '{"pageId":"gid://shopify/Page/1","url":"https://shop.com/pages/x"}',
                        },
                    },
                },
            }),
        });
        const ctx = { admin: { graphql } } as unknown as AuthenticatedContext;

        await expect(getAmbassadorPageMetafield(ctx)).resolves.toEqual({
            pageId: "gid://shopify/Page/1",
            url: "https://shop.com/pages/x",
        });
        expect(graphql.mock.calls[0][1]).toEqual({
            variables: { namespace: "frak", key: "ambassador_page" },
        });
    });

    it("reads a v2 record back as stored", async () => {
        const graphql = vi.fn().mockResolvedValue({
            json: async () => ({
                data: {
                    shop: {
                        metafield: {
                            value: '{"v":2,"published":false,"publishedAt":"2026-10-01T00:00:00.000Z","menuLinks":[{"menuId":"gid://shopify/Menu/1","itemId":"gid://shopify/MenuItem/9"}]}',
                        },
                    },
                },
            }),
        });
        const ctx = { admin: { graphql } } as unknown as AuthenticatedContext;

        await expect(getAmbassadorPageMetafield(ctx)).resolves.toEqual({
            v: 2,
            published: false,
            publishedAt: "2026-10-01T00:00:00.000Z",
            menuLinks: [
                {
                    menuId: "gid://shopify/Menu/1",
                    itemId: "gid://shopify/MenuItem/9",
                },
            ],
        });
    });
});
