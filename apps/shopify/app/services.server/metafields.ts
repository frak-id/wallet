import type { AuthenticatedContext } from "app/types/context";
import { LRUCache } from "lru-cache";
import { log } from "./logger";
import { shopInfo } from "./shop";

const FRAK_NAMESPACE = "frak";
const MODAL_I18N_KEY = "modal_i18n";
const APPEARANCE_KEY = "appearance";
const MERCHANT_ID_KEY = "merchant_id";
const SHARE_URL_KEY = "share_url";
const SHARE_BUTTON_HTML_KEY = "share_button_html";
const LEGACY_INSTALL_DISMISSED_KEY = "legacy_install_dismissed";
const AMBASSADOR_PAGE_KEY = "ambassador_page";

/** The app proxy page; `proxy/ambassador.liquid` renders it only when `v == 2 and published`. */
export type AmbassadorPageRecordV2 = {
    v: 2;
    published: boolean;
    /** First publish, ISO. */
    publishedAt?: string;
    /** Every menu item pointing at the page, added or repointed by the app; removed on hide. */
    menuLinks?: Array<{ menuId: string; itemId: string }>;
    /** The `/pages/` page a switch from v1 renamed and hid; `handle` is unknown when it could not be read. */
    legacy?: {
        pageId: string;
        handle?: string;
        redirectId?: string;
        switchedAt: string;
    };
};

/** An old `/pages/` ambassador page, live until the merchant switches. */
export type AmbassadorPageRecordV1 = {
    pageId: string;
    url: string | null;
    standardLayoutKept?: boolean;
};

/**
 * Per-locale merchant-customisable strings for the banner block, the
 * referral share button, and the post-purchase checkout extension.
 *
 * Stored as a single merchant-owned metaobject of type `frak_i18n` with
 * one "default" entry. Surfaces as a dedicated section in Shopify's
 * Translate & Adapt app, away from the operational shop metafields
 * (modal_i18n, appearance, merchant_id, …).
 *
 * Why merchant-owned (no `$app:` prefix) despite app-owned being the
 * default for app-managed data: app-owned metaobjects are not reliably
 * accessible from Liquid theme app extensions (`shop.metaobjects['$app:…']`
 * returns empty in production stores; documented workarounds rely on the
 * fully-resolved `app--{app_id}--…` type name). Merchant-owned types
 * read cleanly via `shop.metaobjects.frak_i18n.default.<field>`.
 *
 * Resolution chain per surface:
 *   block setting → metaobject field → storefront `| t` → SDK default
 */

const FRAK_I18N_METAOBJECT_TYPE = "frak_i18n";
const FRAK_I18N_SINGLETON_HANDLE = "default";
const FRAK_I18N_DEFINITION_NAME = "Frak texts";
const FRAK_I18N_DEFINITION_DESCRIPTION =
    "Per-language texts for the Frak banner, share button and thank-you card. Use Translate & Adapt for other languages.";
const FRAK_I18N_LANGS = ["en", "fr"] as const;
type FrakI18nLang = (typeof FRAK_I18N_LANGS)[number];

export type FrakI18nFieldDefinition = {
    key: string;
    name: string;
    description: string;
    type: "single_line_text_field" | "multi_line_text_field";
    /**
     * Seed values. The entry's field values are in the shop's default
     * language; the other languages are registered via `translationsRegister`.
     */
    defaults: Partial<Record<FrakI18nLang, string>>;
};

export const FRAK_I18N_FIELDS: FrakI18nFieldDefinition[] = [
    {
        key: "banner_referral_title",
        name: "Banner: referral title",
        description:
            "Referral banner heading shown to referred storefront visitors.",
        type: "single_line_text_field",
        defaults: {
            en: "You've been referred!",
            fr: "Vous avez été parrainé !",
        },
    },
    {
        key: "banner_referral_description",
        name: "Banner: referral description",
        description: "Referral banner body shown under the heading.",
        type: "multi_line_text_field",
        defaults: {
            en: "Make your first purchase to unlock your reward.",
            fr: "Effectuez votre premier achat pour débloquer votre récompense.",
        },
    },
    {
        key: "banner_referral_cta",
        name: "Banner: referral button",
        description: "Referral banner call-to-action label.",
        type: "single_line_text_field",
        defaults: { en: "Got it", fr: "Compris" },
    },
    {
        key: "banner_inapp_title",
        name: "Banner: in-app browser title",
        description:
            "Heading shown when the storefront opens in Instagram or Facebook's in-app browser.",
        type: "single_line_text_field",
        defaults: {
            en: "Open in your browser",
            fr: "Ouvrir dans votre navigateur",
        },
    },
    {
        key: "banner_inapp_description",
        name: "Banner: in-app browser description",
        description:
            "Body shown when the storefront opens in an in-app browser.",
        type: "multi_line_text_field",
        defaults: {
            en: "For the best experience, open this page in your system browser.",
            fr: "Pour une meilleure expérience, ouvrez cette page dans le navigateur de votre téléphone.",
        },
    },
    {
        key: "banner_inapp_cta",
        name: "Banner: in-app browser button",
        description: "Call-to-action label for the in-app browser banner.",
        type: "single_line_text_field",
        defaults: { en: "Open browser", fr: "Ouvrir le navigateur" },
    },
    {
        key: "button_share_text",
        name: "Share button: label",
        description:
            "Storefront share button label. Use {REWARD} to embed the reward amount.",
        type: "single_line_text_field",
        defaults: { en: "Share and earn!", fr: "Partage et gagne !" },
    },
    {
        key: "button_share_no_reward_text",
        name: "Share button: fallback label",
        description:
            "Label shown when rewards are enabled on the share button but no reward is available.",
        type: "single_line_text_field",
        defaults: { en: "Share and earn!", fr: "Partage et gagne !" },
    },
    {
        key: "post_purchase_message",
        name: "Post-purchase: heading",
        description: "Heading on the post-purchase sharing card.",
        type: "single_line_text_field",
        defaults: {
            en: "Earn rewards through sharing",
            fr: "Gagnez des récompenses en partageant",
        },
    },
    {
        key: "post_purchase_description",
        name: "Post-purchase: description",
        description: "Body copy on the post-purchase sharing card.",
        type: "multi_line_text_field",
        defaults: {
            en: "If they buy, they earn... and so do you!",
            fr: "S'ils achètent, ils gagnent… et vous aussi !",
        },
    },
    {
        key: "post_purchase_cta_text",
        name: "Post-purchase: button",
        description: "Call-to-action label on the post-purchase sharing card.",
        type: "single_line_text_field",
        defaults: { en: "Share & earn", fr: "Partager & gagner" },
    },
    {
        key: "post_purchase_badge_text",
        name: "Post-purchase: badge",
        description:
            "Optional pill label above the heading. Leave empty to hide.",
        type: "single_line_text_field",
        defaults: {},
    },
];

export type AppearanceMetafieldValue = {
    logoUrl?: string;
};

export type I18nCustomizations = {
    fr?: SingleLanguageI18nCustomizations;
    en?: SingleLanguageI18nCustomizations;
};

export type MultiLanguageI18nCustomizations = {
    fr?: SingleLanguageI18nCustomizations;
    en?: SingleLanguageI18nCustomizations;
};

export type SingleLanguageI18nCustomizations = Record<string, string>;

/**
 * Read a metafield from the shop
 */
async function readMetafield<T>(
    graphql: AuthenticatedContext["admin"]["graphql"],
    key: string
): Promise<T | null> {
    const response = await graphql(
        `
      query GetShopMetafields($namespace: String!, $key: String!) {
        shop {
          metafield(namespace: $namespace, key: $key) {
            id
            value
            type
          }
        }
      }
    `,
        {
            variables: {
                namespace: FRAK_NAMESPACE,
                key,
            },
        }
    );

    const {
        data: { shop },
    } = await response.json();

    if (shop.metafield?.value) {
        try {
            return JSON.parse(shop.metafield.value) as T;
        } catch (error) {
            log.error({ err: error }, "Error parsing metafield");
        }
    }

    return null;
}

/**
 * Helper function to write to a metafield
 */
async function writeMetafield<T>(
    ctx: AuthenticatedContext,
    key: string,
    value: T | null
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    return writeMetafields(ctx, [{ key, value }]);
}

/**
 * Write (or delete) several metafields in one mutation, so callers can't leave a half-written pair behind. Every entry must be a write or every entry a delete.
 */
async function writeMetafields<T>(
    ctx: AuthenticatedContext,
    entries: Array<{ key: string; value: T | null }>
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    const {
        admin: { graphql },
    } = ctx;
    const shopId = await getShopId(ctx);

    // Get the right query depending on the value (either create / update or delete)
    const query = entries.every((entry) => entry.value)
        ? graphql(
              `
          mutation CreateOrUpdateShopMetafield(
            $metafields: [MetafieldsSetInput!]!
          ) {
            metafieldsSet(metafields: $metafields) {
              metafields {
                id
                namespace
                key
                value
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
              {
                  variables: {
                      metafields: entries.map((entry) => ({
                          namespace: FRAK_NAMESPACE,
                          key: entry.key,
                          type: "json",
                          value: entry.value
                              ? JSON.stringify(entry.value)
                              : undefined,
                          ownerId: shopId,
                      })),
                  },
              }
          )
        : graphql(
              `
          mutation DeleteShopMetafield(
            $metafields: [MetafieldIdentifierInput!]!
          ) {
            metafieldsDelete(metafields: $metafields) {
              deletedMetafields {
                key
                namespace
                ownerId
              }
              userErrors {
                field
                message
              }
            }
          }
        `,
              {
                  variables: {
                      metafields: entries.map((entry) => ({
                          namespace: FRAK_NAMESPACE,
                          key: entry.key,
                          ownerId: shopId,
                      })),
                  },
              }
          );

    const response = await query;

    const {
        data: { metafieldsSet, metafieldsDelete },
    } = await response.json();

    return {
        success:
            metafieldsSet?.userErrors?.length === 0 ||
            metafieldsDelete?.userErrors?.length === 0,
        userErrors: metafieldsSet?.userErrors || metafieldsDelete?.userErrors,
    };
}

/**
 * Parse a stored i18n metafield value into the normalized multi-language structure.
 */
export function parseI18nMetafield(
    value:
        | SingleLanguageI18nCustomizations
        | MultiLanguageI18nCustomizations
        | null
): I18nCustomizations {
    if (value) {
        const isFlatStructure =
            value && typeof value === "object" && !value.fr && !value.en;

        if (isFlatStructure) {
            return {
                en: value as Record<string, string>,
                fr: {},
            };
        }

        return value as I18nCustomizations;
    }

    return { fr: {}, en: {} };
}

/**
 * Get the i18n customizations from shop metafields
 */
export async function getI18nCustomizations({
    admin: { graphql },
}: AuthenticatedContext): Promise<I18nCustomizations> {
    const value = await readMetafield<
        SingleLanguageI18nCustomizations | MultiLanguageI18nCustomizations
    >(graphql, MODAL_I18N_KEY);

    return parseI18nMetafield(value);
}

/**
 * Drop empty-string entries so cleared fields fall back to SDK defaults
 * instead of persisting an override that the SDK would honour as a valid
 * (empty) translation.
 */
export function stripEmptyEntries(
    obj?: SingleLanguageI18nCustomizations
): SingleLanguageI18nCustomizations {
    if (!obj) return {};
    return Object.fromEntries(
        Object.entries(obj).filter(([, v]) => typeof v === "string" && v !== "")
    );
}

/**
 * Update the i18n customizations in shop metafields
 */
export async function updateI18nCustomizations(
    context: AuthenticatedContext,
    customizations: I18nCustomizations
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    const filtered: I18nCustomizations = {
        fr: stripEmptyEntries(customizations.fr),
        en: stripEmptyEntries(customizations.en),
    };

    const hasFrenchData = Object.keys(filtered.fr ?? {}).length > 0;
    const hasEnglishData = Object.keys(filtered.en ?? {}).length > 0;

    // All cleared → delete the metafield so the SDK falls back to defaults
    if (!hasFrenchData && !hasEnglishData) {
        return writeMetafield(context, MODAL_I18N_KEY, null);
    }

    const computedValueToStore = buildMetafieldValue(filtered, {
        hasFrenchData,
        hasEnglishData,
    });

    return writeMetafield(context, MODAL_I18N_KEY, computedValueToStore);
}

/**
 * Helper to compute the value we want to persist in the metafield, while keeping
 * the main updateI18nCustomizations function simple.
 */
export function buildMetafieldValue(
    customizations: I18nCustomizations,
    {
        hasFrenchData,
        hasEnglishData,
    }: {
        hasFrenchData: boolean;
        hasEnglishData: boolean;
    }
):
    | I18nCustomizations
    | SingleLanguageI18nCustomizations
    | Record<string, never> {
    const singleLanguageKey =
        hasEnglishData && !hasFrenchData
            ? "en"
            : hasFrenchData && !hasEnglishData
              ? "fr"
              : null;

    if (hasFrenchData && hasEnglishData) {
        return {
            fr: customizations.fr ?? {},
            en: customizations.en ?? {},
        };
    }

    if (singleLanguageKey) {
        const translations = customizations[singleLanguageKey] as Record<
            string,
            string
        >;
        return translations;
    }

    return {};
}

/**
 * Normalize appearance: return null if logoUrl is empty/missing.
 */
export function polishAppearance(
    appearance: AppearanceMetafieldValue
): AppearanceMetafieldValue | null {
    return appearance?.logoUrl?.length ? appearance : null;
}

export async function getAppearanceMetafield({
    admin: { graphql },
}: AuthenticatedContext): Promise<AppearanceMetafieldValue> {
    const value = await readMetafield<AppearanceMetafieldValue>(
        graphql,
        APPEARANCE_KEY
    );

    return value ?? {};
}

export async function updateAppearanceMetafield(
    context: AuthenticatedContext,
    appearance: AppearanceMetafieldValue
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    // Polish up the object (right now only the logo url, so if not present set it to null)
    const polishedAppearance = polishAppearance(appearance);
    return writeMetafield(context, APPEARANCE_KEY, polishedAppearance);
}

/**
 * Read the cached merchantId from shop metafields.
 */
export async function getMerchantIdMetafield({
    admin: { graphql },
}: AuthenticatedContext): Promise<string | null> {
    return readMetafield<string>(graphql, MERCHANT_ID_KEY);
}

/**
 * Write merchantId to shop metafields so Liquid templates can read it.
 */
export async function writeMerchantIdMetafield(
    context: AuthenticatedContext,
    merchantId: string
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    return writeMetafield(context, MERCHANT_ID_KEY, merchantId);
}

/** Raw `frak.ambassador_page` JSON: shape-check it with `parseAmbassadorRecord` before use. */
export async function getAmbassadorPageMetafield({
    admin: { graphql },
}: AuthenticatedContext): Promise<
    AmbassadorPageRecordV1 | AmbassadorPageRecordV2 | null
> {
    return readMetafield<AmbassadorPageRecordV1 | AmbassadorPageRecordV2>(
        graphql,
        AMBASSADOR_PAGE_KEY
    );
}

/** Replace the whole ambassador page record: spread the existing one to keep fields you do not change. */
export async function writeAmbassadorPageMetafield(
    context: AuthenticatedContext,
    record: AmbassadorPageRecordV2
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    return writeMetafield(context, AMBASSADOR_PAGE_KEY, record);
}

/**
 * Get the shop ID for metafield operations
 */
export async function getShopId(ctx: AuthenticatedContext): Promise<string> {
    const info = await shopInfo(ctx);
    return info.id;
}

const i18nMetaobjectSyncedShops = new LRUCache<string, boolean>({
    max: 512,
    ttl: 30 * 60_000,
});

const IGNORABLE_METAOBJECT_DEFINITION_ERROR_CODES = new Set(["TAKEN"]);

type GraphQLBody<TData> = {
    data?: TData;
    errors?: Array<{ message: string }>;
};

/**
 * Boilerplate-free GraphQL call. Logs and returns `null` on transport
 * errors, JSON parse failures, or top-level GraphQL errors; callers
 * handle `userErrors` from the returned data.
 */
async function runGraphQL<TData>(
    graphql: AuthenticatedContext["admin"]["graphql"],
    label: string,
    query: string,
    variables: Record<string, unknown>
): Promise<TData | null> {
    try {
        const response = await graphql(query, { variables });
        const body = (await response.json()) as GraphQLBody<TData>;
        if (body.errors?.length) {
            log.error(
                { label, errors: body.errors },
                "frakI18n top-level errors"
            );
            return null;
        }
        return body.data ?? null;
    } catch (error) {
        log.error({ err: error, label }, "frakI18n request threw");
        return null;
    }
}

/**
 * Single round-trip read of the singleton state. The orchestrator uses
 * this to decide whether to create the definition and/or seed the entry.
 */
async function readFrakI18nState(
    context: AuthenticatedContext
): Promise<{ definitionExists: boolean; entryId: string | null } | null> {
    const data = await runGraphQL<{
        metaobjectDefinitionByType?: { id?: string } | null;
        metaobjectByHandle?: { id?: string } | null;
    }>(
        context.admin.graphql,
        "state read",
        `#graphql
        query ReadFrakI18nState(
            $type: String!
            $entryHandle: MetaobjectHandleInput!
        ) {
            metaobjectDefinitionByType(type: $type) { id }
            metaobjectByHandle(handle: $entryHandle) { id }
        }`,
        {
            type: FRAK_I18N_METAOBJECT_TYPE,
            entryHandle: {
                type: FRAK_I18N_METAOBJECT_TYPE,
                handle: FRAK_I18N_SINGLETON_HANDLE,
            },
        }
    );
    if (!data) return null;
    return {
        definitionExists: Boolean(data.metaobjectDefinitionByType?.id),
        entryId: data.metaobjectByHandle?.id ?? null,
    };
}

async function createFrakI18nDefinition(
    context: AuthenticatedContext
): Promise<boolean> {
    const data = await runGraphQL<{
        metaobjectDefinitionCreate?: {
            userErrors?: Array<{ code?: string; message: string }>;
        };
    }>(
        context.admin.graphql,
        "definition create",
        `#graphql
        mutation CreateFrakI18nDefinition(
            $definition: MetaobjectDefinitionCreateInput!
        ) {
            metaobjectDefinitionCreate(definition: $definition) {
                metaobjectDefinition { id }
                userErrors { field message code }
            }
        }`,
        {
            definition: {
                type: FRAK_I18N_METAOBJECT_TYPE,
                name: FRAK_I18N_DEFINITION_NAME,
                description: FRAK_I18N_DEFINITION_DESCRIPTION,
                access: { storefront: "PUBLIC_READ" },
                capabilities: {
                    publishable: { enabled: true },
                    translatable: { enabled: true },
                },
                fieldDefinitions: FRAK_I18N_FIELDS.map((f) => ({
                    key: f.key,
                    name: f.name,
                    description: f.description,
                    type: f.type,
                })),
            },
        }
    );
    if (!data) return false;
    const errors = data.metaobjectDefinitionCreate?.userErrors ?? [];
    const blocking = errors.filter(
        (e) =>
            !e.code || !IGNORABLE_METAOBJECT_DEFINITION_ERROR_CODES.has(e.code)
    );
    if (blocking.length > 0) {
        log.error({ blocking }, "frakI18n definition create rejected");
        return false;
    }
    return true;
}

/**
 * Create the singleton entry with bundled EN seeds. Only invoked when
 * the state read confirmed no entry exists yet, so merchant edits on
 * existing EN values are never overwritten. `publishable.status = ACTIVE`
 * requires the definition's `publishable: { enabled: true }` capability.
 */
async function upsertFrakI18nEntry(
    context: AuthenticatedContext
): Promise<string | null> {
    const fields = FRAK_I18N_FIELDS.flatMap((f) =>
        f.defaults.en ? [{ key: f.key, value: f.defaults.en }] : []
    );
    const data = await runGraphQL<{
        metaobjectUpsert?: {
            metaobject?: { id?: string } | null;
            userErrors?: Array<{
                field?: string[];
                message: string;
                code?: string;
            }>;
        };
    }>(
        context.admin.graphql,
        "entry upsert",
        `#graphql
        mutation UpsertFrakI18nEntry(
            $handle: MetaobjectHandleInput!
            $metaobject: MetaobjectUpsertInput!
        ) {
            metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
                metaobject { id }
                userErrors { field message code }
            }
        }`,
        {
            handle: {
                type: FRAK_I18N_METAOBJECT_TYPE,
                handle: FRAK_I18N_SINGLETON_HANDLE,
            },
            metaobject: {
                fields,
                capabilities: { publishable: { status: "ACTIVE" } },
            },
        }
    );
    if (!data) return null;
    const result = data.metaobjectUpsert;
    if (result?.userErrors?.length) {
        log.error(
            { userErrors: result.userErrors },
            "frakI18n entry upsert userErrors"
        );
    }
    return result?.metaobject?.id ?? null;
}

export type FrakI18nFieldTranslationState = {
    /** Language of the entry's field values, i.e. the shop's default language. */
    sourceLang: string;
    valueByKey: Map<string, string>;
    digestByKey: Map<string, string>;
    translatedKeys: Record<FrakI18nLang, Set<string>>;
};

type TranslationRow = { key: string; value?: string };

/**
 * Fetch the field values, their digests and language, and the existing
 * translations for every bundled language. Metaobjects expose one
 * translatable entry PER field, keyed by our field keys.
 */
async function readFrakI18nFieldTranslationState(
    context: AuthenticatedContext,
    entryId: string
): Promise<FrakI18nFieldTranslationState | null> {
    const data = await runGraphQL<{
        translatableResourcesByIds?: {
            nodes?: Array<
                {
                    translatableContent?: Array<{
                        key: string;
                        digest?: string;
                        locale?: string;
                        value?: string;
                    }>;
                } & Partial<Record<FrakI18nLang, TranslationRow[]>>
            >;
        };
    }>(
        context.admin.graphql,
        "translation state read",
        `#graphql
        query ReadFrakI18nFieldTranslationState($resourceIds: [ID!]!) {
            translatableResourcesByIds(first: 1, resourceIds: $resourceIds) {
                nodes {
                    translatableContent { key digest locale value }
                    en: translations(locale: "en") { key value }
                    fr: translations(locale: "fr") { key value }
                }
            }
        }`,
        { resourceIds: [entryId] }
    );
    if (!data) return null;
    const node = data.translatableResourcesByIds?.nodes?.[0];
    const content = node?.translatableContent ?? [];
    const valueByKey = new Map<string, string>();
    const digestByKey = new Map<string, string>();
    for (const c of content) {
        if (typeof c.value === "string") valueByKey.set(c.key, c.value);
        if (typeof c.digest === "string") digestByKey.set(c.key, c.digest);
    }
    const translated = (rows: TranslationRow[] | undefined) =>
        new Set((rows ?? []).filter((t) => t.value?.length).map((t) => t.key));
    return {
        sourceLang: (content[0]?.locale ?? "").split("-")[0].toLowerCase(),
        valueByKey,
        digestByKey,
        translatedKeys: { en: translated(node?.en), fr: translated(node?.fr) },
    };
}

function isFrakI18nLang(lang: string): lang is FrakI18nLang {
    return (FRAK_I18N_LANGS as readonly string[]).includes(lang);
}

/**
 * Field values still holding the English seed on a shop whose default
 * language we bundle another seed for. Merchant edits never match a seed.
 */
export function frakI18nSeedsToRelocalize(
    state: FrakI18nFieldTranslationState
): Array<{ key: string; value: string }> {
    const lang = state.sourceLang;
    if (lang === "en" || !isFrakI18nLang(lang)) return [];
    return FRAK_I18N_FIELDS.flatMap((f) => {
        const seed = f.defaults[lang];
        const english = f.defaults.en;
        if (!seed || !english || state.valueByKey.get(f.key) !== english)
            return [];
        return [{ key: f.key, value: seed }];
    });
}

/** Bundled seeds for `lang` on fields that have no translation in it yet. */
export function missingFrakI18nTranslations(
    state: FrakI18nFieldTranslationState,
    lang: FrakI18nLang
): Array<{ key: string; value: string; digest: string }> {
    if (lang === state.sourceLang) return [];
    return FRAK_I18N_FIELDS.flatMap((f) => {
        const value = f.defaults[lang];
        const digest = state.digestByKey.get(f.key);
        if (!value || !digest || state.translatedKeys[lang].has(f.key))
            return [];
        return [{ key: f.key, value, digest }];
    });
}

async function updateFrakI18nEntryFields(
    context: AuthenticatedContext,
    entryId: string,
    fields: Array<{ key: string; value: string }>
): Promise<boolean> {
    const data = await runGraphQL<{
        metaobjectUpdate?: {
            userErrors?: Array<{ message: string; code?: string }>;
        };
    }>(
        context.admin.graphql,
        "entry relocalize",
        `#graphql
        mutation RelocalizeFrakI18nEntry(
            $id: ID!
            $metaobject: MetaobjectUpdateInput!
        ) {
            metaobjectUpdate(id: $id, metaobject: $metaobject) {
                metaobject { id }
                userErrors { field message code }
            }
        }`,
        { id: entryId, metaobject: { fields } }
    );
    if (!data) return false;
    const errors = data.metaobjectUpdate?.userErrors ?? [];
    if (errors.length > 0) {
        log.error({ errors }, "frakI18n entry relocalize rejected");
        return false;
    }
    return true;
}

// Exported for unit testing.
export async function registerFrakI18nTranslations(
    context: AuthenticatedContext,
    entryId: string,
    locale: FrakI18nLang,
    translations: Array<{ key: string; value: string; digest: string }>
): Promise<boolean> {
    if (translations.length === 0) return true;
    const data = await runGraphQL<{
        translationsRegister?: {
            userErrors?: Array<{ message: string; code?: string }>;
        };
    }>(
        context.admin.graphql,
        `${locale} register`,
        `#graphql
        mutation RegisterFrakI18nTranslations(
            $resourceId: ID!
            $translations: [TranslationInput!]!
        ) {
            translationsRegister(
                resourceId: $resourceId
                translations: $translations
            ) {
                userErrors { field message code }
            }
        }`,
        {
            resourceId: entryId,
            translations: translations.map((t) => ({
                locale,
                key: t.key,
                value: t.value,
                translatableContentDigest: t.digest,
            })),
        }
    );
    if (!data) return false;
    const errors = data.translationsRegister?.userErrors ?? [];
    if (errors.length > 0) {
        // Shops without that locale enabled reject every translation
        // with INVALID_LOCALE_FOR_SHOP. Treat that as a cacheable no-op
        // success: it lets us skip the `read_locales`-scoped shopLocales
        // precheck entirely, and avoids re-running the sync on every load.
        const onlyInvalidLocale = errors.every(
            (e) => e.code === "INVALID_LOCALE_FOR_SHOP"
        );
        if (onlyInvalidLocale) {
            return true;
        }
        log.error({ errors, locale }, "frakI18n translations rejected");
        return false;
    }
    return true;
}

/**
 * Idempotent: ensure the `frak_i18n` metaobject definition exists, create
 * the singleton entry when missing, put its values in the shop's default
 * language, then register the other bundled languages as translations.
 * Merchant edits and existing translations are never overwritten.
 *
 * Cached per shop for 30 minutes — but only on full success, so partial
 * failures stay retryable on the next loader call.
 */
export async function ensureFrakI18nMetaobject(
    context: AuthenticatedContext
): Promise<void> {
    const shop = await shopInfo(context);
    const cacheKey = shop.normalizedDomain;
    if (i18nMetaobjectSyncedShops.get(cacheKey)) return;

    const state = await readFrakI18nState(context);
    if (!state) return;
    if (!state.definitionExists) {
        const created = await createFrakI18nDefinition(context);
        if (!created) return;
    }
    const entryId = state.entryId ?? (await upsertFrakI18nEntry(context));
    if (!entryId) return;

    const synced = await syncFrakI18nLanguages(context, entryId);
    if (synced) i18nMetaobjectSyncedShops.set(cacheKey, true);
}

/**
 * The entry is created with English seeds before the shop's default language
 * is known (the translatable content tells us, without `read_locales`).
 */
async function syncFrakI18nLanguages(
    context: AuthenticatedContext,
    entryId: string
): Promise<boolean> {
    let state = await readFrakI18nFieldTranslationState(context, entryId);
    if (!state) return false;
    const relocalized = frakI18nSeedsToRelocalize(state);
    if (relocalized.length > 0) {
        const updated = await updateFrakI18nEntryFields(
            context,
            entryId,
            relocalized
        );
        if (!updated) return false;
        // New values mean new digests for the translations below.
        state = await readFrakI18nFieldTranslationState(context, entryId);
        if (!state) return false;
    }
    for (const lang of FRAK_I18N_LANGS) {
        const missing = missingFrakI18nTranslations(state, lang);
        const registered = await registerFrakI18nTranslations(
            context,
            entryId,
            lang,
            missing
        );
        if (!registered) return false;
    }
    return true;
}

/**
 * Whether the merchant confirmed they completed the manual (legacy-theme)
 * install. Used to hide the install block on the dashboard once done.
 */
export async function getLegacyInstallDismissed({
    admin: { graphql },
}: AuthenticatedContext): Promise<boolean> {
    try {
        const value = await readMetafield<boolean>(
            graphql,
            LEGACY_INSTALL_DISMISSED_KEY
        );
        return value === true;
    } catch (error) {
        log.error({ err: error }, "legacyInstall dismissed read failed");
        return false;
    }
}

/**
 * Persist the merchant's confirmation of the manual install.
 */
export async function setLegacyInstallDismissed(
    context: AuthenticatedContext,
    dismissed: boolean
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    // Store a real boolean (metafield type is json); writing null deletes it.
    return writeMetafield(
        context,
        LEGACY_INSTALL_DISMISSED_KEY,
        dismissed ? true : null
    );
}

/**
 * Read the share URL pattern merchants reference from their email-tool
 * templates (Klaviyo, Omnisend, …) instead of hard-coding the storefront host.
 */
export async function getShareUrlMetafield({
    admin: { graphql },
}: AuthenticatedContext): Promise<string | null> {
    return readMetafield<string>(graphql, SHARE_URL_KEY);
}

/**
 * Write the share URL pattern.
 */
export async function writeShareUrlMetafield(
    context: AuthenticatedContext,
    shareUrl: string
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    return writeMetafield(context, SHARE_URL_KEY, shareUrl);
}

/**
 * Read the paste-in share button HTML snippet. Built server-side by
 * `ensureKlaviyoShareMetafields`, so it always reflects the current domain.
 */
export async function getShareButtonHtmlMetafield({
    admin: { graphql },
}: AuthenticatedContext): Promise<string | null> {
    return readMetafield<string>(graphql, SHARE_BUTTON_HTML_KEY);
}

/**
 * Write the paste-in share button HTML snippet.
 */
export async function writeShareButtonHtmlMetafield(
    context: AuthenticatedContext,
    html: string
): Promise<{
    success: boolean;
    userErrors: Array<{ field: string; message: string }>;
}> {
    return writeMetafield(context, SHARE_BUTTON_HTML_KEY, html);
}

/**
 * Build the canonical share URL for a given storefront host. `?frakAction=share`
 * is an SDK contract — `handleActionQueryParam` in
 * `sdk/components/src/bootstrap/initFrakSdk.ts` reads it.
 */
export function buildShareUrl(domain: string): string {
    return `https://${domain}/?frakAction=share`;
}

/**
 * Build the paste-in email share button HTML snippet. Inline styles only —
 * email clients strip `<style>` blocks.
 */
export function buildShareButtonHtml(domain: string): string {
    const shareUrl = buildShareUrl(domain);
    return `<a href="${shareUrl}" style="display:inline-block;padding:12px 28px;background-color:#121212;color:#ffffff;text-decoration:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;line-height:1.4;border-radius:6px;">Share &amp; earn</a>`;
}
