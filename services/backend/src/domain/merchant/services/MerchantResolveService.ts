import { processCss, processScopedCss } from "@backend-utils";
import type { Language } from "@frak-labs/core-sdk";
import { LRUCache } from "lru-cache";
import { keccak256, toHex } from "viem";
import type { MerchantRepository } from "../repositories/MerchantRepository";
import type {
    LocalizableString,
    MerchantResolveResponse,
    Placement,
    Platform,
    ResolvedPlacement,
    ResolvedSdkConfig,
    SdkConfig,
} from "../schemas";

/**
 * Lowercased on both write and read: package ids are case-sensitive in
 * principle, but admins typo case and the failure mode is a 404 that looks
 * exactly like a broken SDK. Unrelated to `getNormalizedDomain`, which must
 * not change because setup codes are keccak'd from it.
 */
export function normalizePackageId(
    packageId: string,
    platform: Platform
): string {
    return `${platform}:${packageId.trim().toLowerCase()}`;
}

function processRawCss(rawCss: string | null | undefined): string | undefined {
    if (rawCss) return processCss(rawCss);
    return rawCss ?? undefined;
}

function resolveLocalizable(
    value: LocalizableString | undefined,
    lang: Language
): string | undefined {
    if (value === undefined) return undefined;
    if (typeof value === "string") return value;
    // Fall through lang -> default -> other langs so a partially-translated
    // field never renders blank.
    return value[lang] ?? value.default ?? value.en ?? value.fr;
}

/**
 * Resolve a fixed set of localizable text fields on a component to plain
 * per-language strings, dropping any that resolve to `undefined`. Keyed by the
 * field names so each component just declares which of its keys are localizable.
 */
function resolveLocalizableFields<K extends string>(
    component: Partial<Record<K, LocalizableString>>,
    fields: readonly K[],
    lang: Language
): Partial<Record<K, string>> {
    const resolved: Partial<Record<K, string>> = {};
    for (const field of fields) {
        const value = resolveLocalizable(component[field], lang);
        if (value !== undefined) resolved[field] = value;
    }
    return resolved;
}

const AMBASSADOR_TEXT_FIELDS = [
    "heroTitle",
    "heroLede",
    "heroRewardCaption",
    "heroCtaLabel",
    "rewardHeading",
    "rewardLede",
    "rewardCtaLabel",
    "referralCtaLabel",
    "faq1Question",
    "faq1Answer",
    "faq2Question",
    "faq2Answer",
    "faq3Question",
    "faq3Answer",
    "faq4Question",
    "faq4Answer",
    "faq5Question",
    "faq5Answer",
] as const;

type StoredRewardReminder = NonNullable<
    NonNullable<SdkConfig["components"]>["rewardReminder"]
>;
type ResolvedRewardReminder = NonNullable<
    NonNullable<ResolvedSdkConfig["components"]>["rewardReminder"]
>;

function resolveRewardReminder(
    reminder: StoredRewardReminder | undefined,
    lang: Language
): ResolvedRewardReminder | undefined {
    if (!reminder) return undefined;
    return {
        ...resolveLocalizableFields(
            reminder,
            ["title", "description", "cta"] as const,
            lang
        ),
        ...(reminder.enabled !== undefined && { enabled: reminder.enabled }),
        ...(reminder.position && { position: reminder.position }),
        ...(reminder.css && { css: reminder.css }),
    };
}

type StoredAmbassador = NonNullable<
    NonNullable<SdkConfig["components"]>["ambassador"]
>;
type ResolvedAmbassador = NonNullable<
    NonNullable<ResolvedSdkConfig["components"]>["ambassador"]
>;

/**
 * Unlike the other components, a text missing in the visitor's language never
 * borrows another language: the page's own default in that language wins.
 */
function resolveAmbassador(
    ambassador: StoredAmbassador | undefined,
    lang: Language,
    explorerHeroImageUrl: string | undefined
): ResolvedAmbassador | undefined {
    const resolved: ResolvedAmbassador = {};
    for (const field of AMBASSADOR_TEXT_FIELDS) {
        const value = ambassador?.[field];
        const text =
            typeof value === "string"
                ? value
                : (value?.[lang] ?? value?.default);
        if (text !== undefined) resolved[field] = text;
    }
    const stored = ambassador?.heroImageUrl;
    const heroImageUrl =
        stored === "none" ? undefined : (stored ?? explorerHeroImageUrl);
    if (heroImageUrl) resolved.heroImageUrl = heroImageUrl;
    if (ambassador?.accentColor) resolved.accentColor = ambassador.accentColor;
    return Object.keys(resolved).length > 0 ? resolved : undefined;
}

function processRawScopedCss(
    rawCss: string | undefined,
    scope: string
): string | undefined {
    if (rawCss) return processScopedCss(rawCss, scope);
    return rawCss;
}

function stripRawCss<T extends { rawCss?: unknown }>(
    obj: T
): Omit<T, "rawCss"> {
    const { rawCss: _, ...rest } = obj;
    return rest;
}

export class MerchantResolveService {
    private readonly responseCache = new LRUCache<
        string,
        { value: MerchantResolveResponse }
    >({
        max: 512,
        ttl: 10 * 60 * 1000,
    });

    constructor(readonly merchantRepository: MerchantRepository) {}

    processSdkConfigCss(config: SdkConfig): SdkConfig {
        const result = { ...config };

        if (result.rawCss !== undefined) {
            result.css = processRawCss(result.rawCss);
        }

        if (result.placements) {
            const processedPlacements: NonNullable<SdkConfig["placements"]> =
                {};
            for (const [id, placement] of Object.entries(result.placements)) {
                processedPlacements[id] = this.processPlacementCss(
                    id,
                    placement
                );
            }
            result.placements = processedPlacements;
        }

        if (result.components) {
            result.components = this.processComponentsCss(result.components);
        }

        return result;
    }

    private normalizeQueryLang(
        lang: string | undefined
    ): "en" | "fr" | undefined {
        if (lang === "en" || lang === "fr") return lang;
        return undefined;
    }

    private buildCacheKey(
        lookup: { id?: string; domain?: string; packageKey?: string },
        safeLang: "en" | "fr" | undefined
    ): string {
        if (lookup.id) return `id:${lookup.id}:${safeLang ?? ""}`;
        if (lookup.packageKey)
            return `pkg:${lookup.packageKey}:${safeLang ?? ""}`;
        return `domain:${lookup.domain}:${safeLang ?? ""}`;
    }

    private async findMerchant(lookup: {
        id?: string;
        domain?: string;
        packageKey?: string;
    }) {
        if (lookup.id) return this.merchantRepository.findById(lookup.id);
        if (lookup.packageKey)
            return this.merchantRepository.findByAllowedPackageId(
                lookup.packageKey
            );
        if (lookup.domain)
            return (
                (await this.merchantRepository.findByDomain(lookup.domain)) ??
                this.merchantRepository.findByAllowedDomain(lookup.domain)
            );
        return null;
    }

    async resolve({
        id,
        domain,
        packageId,
        platform,
        lang,
    }: {
        id?: string;
        domain?: string;
        packageId?: string;
        platform?: Platform;
        lang?: string;
    }): Promise<MerchantResolveResponse | null> {
        const safeLang = this.normalizeQueryLang(lang);
        const packageKey =
            packageId && platform
                ? normalizePackageId(packageId, platform)
                : undefined;
        const lookup = { id, domain, packageKey };
        const cacheKey = this.buildCacheKey(lookup, safeLang);
        const cached = this.responseCache.get(cacheKey);
        if (cached) return cached.value;

        const merchant = await this.findMerchant(lookup);
        if (!merchant) return null;

        const productId =
            merchant.productId ?? keccak256(toHex(domain ?? merchant.domain));
        const resolvedLang = this.resolveLanguage(merchant.sdkConfig, safeLang);
        const resolvedSdkConfig = this.buildResolvedSdkConfig(
            merchant.sdkConfig,
            resolvedLang,
            merchant.explorerConfig?.heroImageUrl
        );

        const response: MerchantResolveResponse = {
            merchantId: merchant.id,
            productId,
            name: merchant.name,
            domain: merchant.domain,
            allowedDomains: [
                merchant.domain,
                ...(merchant.allowedDomains ?? []),
            ],
            ...(resolvedSdkConfig && { sdkConfig: resolvedSdkConfig }),
        };

        this.responseCache.set(cacheKey, { value: response });
        return response;
    }

    invalidateForMerchant(merchant: {
        id: string;
        domain: string;
        allowedDomains?: string[] | null;
        allowedPackageIds?: string[] | null;
    }): void {
        const langs = ["", "fr", "en"] as const;
        const domains = [merchant.domain, ...(merchant.allowedDomains ?? [])];
        for (const domain of domains) {
            for (const lang of langs) {
                this.responseCache.delete(`domain:${domain}:${lang}`);
            }
        }
        for (const packageKey of merchant.allowedPackageIds ?? []) {
            for (const lang of langs) {
                this.responseCache.delete(`pkg:${packageKey}:${lang}`);
            }
        }
        for (const lang of langs) {
            this.responseCache.delete(`id:${merchant.id}:${lang}`);
        }
    }

    private processPlacementCss(
        placementId: string,
        placement: Placement
    ): Placement {
        const result = { ...placement };

        if (result.rawCss !== undefined) {
            result.css = processRawCss(result.rawCss);
        }

        if (result.components) {
            result.components = this.processComponentsCss(
                result.components,
                placementId
            );
        }

        return result;
    }

    /**
     * Sanitize each component's `rawCss` into scoped/minified `css`. With a
     * `placementId`, the share/open-in-app/banner elements are scoped to that
     * placement; `buttonWallet` is a fixed overlay and is never scoped. The
     * same component shape backs both placement-level and global config.
     */
    private processComponentsCss(
        components: NonNullable<SdkConfig["components"]>,
        placementId?: string
    ): NonNullable<SdkConfig["components"]> {
        const scoped = (rawCss: string, element: string) =>
            placementId
                ? processRawScopedCss(
                      rawCss,
                      `${element}[placement="${placementId}"]`
                  )
                : processRawCss(rawCss);

        const result = { ...components };

        if (!placementId && result.rewardReminder?.rawCss !== undefined) {
            result.rewardReminder = {
                ...result.rewardReminder,
                css: processRawCss(result.rewardReminder.rawCss),
            };
        }

        const selectors = [
            ["buttonShare", "frak-button-share"],
            ["buttonWallet", null],
            ["openInApp", "frak-open-in-app"],
            ["banner", "frak-banner"],
        ] as const;

        for (const [key, selector] of selectors) {
            const component = result[key];
            if (component?.rawCss === undefined) continue;
            result[key] = {
                ...component,
                css: selector
                    ? scoped(component.rawCss, selector)
                    : processRawCss(component.rawCss),
            } as typeof component;
        }

        return result;
    }

    private resolveLanguage(
        sdkConfig: SdkConfig | null | undefined,
        queryLang: Language | undefined
    ): Language {
        return sdkConfig?.lang ?? queryLang ?? "en";
    }

    private mergeTranslations(
        defaultTranslations: Record<string, string> | undefined,
        langTranslations: Record<string, string> | undefined
    ): Record<string, string> | undefined {
        if (!defaultTranslations && !langTranslations) return undefined;
        return { ...defaultTranslations, ...langTranslations };
    }

    private buildResolvedPlacements(
        placements: SdkConfig["placements"],
        lang: Language
    ): Record<string, ResolvedPlacement> | undefined {
        if (!placements) return undefined;

        const resolvedPlacements: Record<string, ResolvedPlacement> = {};
        for (const [id, placement] of Object.entries(placements)) {
            const placementTranslations = this.mergeTranslations(
                placement.translations?.default,
                placement.translations?.[lang]
            );

            resolvedPlacements[id] = {
                ...(placement.components && {
                    components: this.buildResolvedComponents(
                        placement.components,
                        lang
                    ),
                }),
                ...(placement.targetInteraction && {
                    targetInteraction: placement.targetInteraction,
                }),
                ...(placement.rewardKind && {
                    rewardKind: placement.rewardKind,
                }),
                ...(placementTranslations && {
                    translations: placementTranslations,
                }),
                ...(placement.css && { css: placement.css }),
            };
        }

        return resolvedPlacements;
    }

    private buildResolvedSdkConfig(
        sdkConfig: SdkConfig | null | undefined,
        lang: Language,
        explorerHeroImageUrl: string | undefined
    ): ResolvedSdkConfig | undefined {
        const ambassador = resolveAmbassador(
            sdkConfig?.components?.ambassador,
            lang,
            explorerHeroImageUrl
        );
        const rewardReminder = resolveRewardReminder(
            sdkConfig?.components?.rewardReminder,
            lang
        );
        // Photo-only, with no `lang`: the page keeps resolving its own language.
        if (!sdkConfig) return ambassador && { components: { ambassador } };

        const components = sdkConfig.components
            ? this.buildResolvedComponents(sdkConfig.components, lang)
            : undefined;

        const mergedTranslations = this.mergeTranslations(
            sdkConfig.translations?.default,
            sdkConfig.translations?.[lang]
        );
        const resolvedPlacements = this.buildResolvedPlacements(
            sdkConfig.placements,
            lang
        );

        return {
            name: sdkConfig.name ?? undefined,
            logoUrl: sdkConfig.logoUrl ?? undefined,
            homepageLink: sdkConfig.homepageLink ?? undefined,
            currency: sdkConfig.currency ?? undefined,
            lang,
            ...(sdkConfig.hidden && { hidden: true }),
            css: sdkConfig.css ?? undefined,
            ...(mergedTranslations && { translations: mergedTranslations }),
            ...(resolvedPlacements && { placements: resolvedPlacements }),
            ...((components || ambassador || rewardReminder) && {
                components: {
                    ...components,
                    ...(ambassador && { ambassador }),
                    ...(rewardReminder && { rewardReminder }),
                },
            }),
            ...(sdkConfig.attribution && {
                attribution: sdkConfig.attribution,
            }),
        };
    }

    private buildResolvedComponents(
        components: NonNullable<SdkConfig["components"]>,
        lang: Language
    ): ResolvedPlacement["components"] {
        const { buttonShare, buttonWallet, openInApp, postPurchase, banner } =
            components;
        return {
            ...(buttonShare && {
                buttonShare: {
                    ...resolveLocalizableFields(
                        buttonShare,
                        ["text", "noRewardText"] as const,
                        lang
                    ),
                    ...(buttonShare.clickAction && {
                        clickAction: buttonShare.clickAction,
                    }),
                    ...(buttonShare.css && { css: buttonShare.css }),
                },
            }),
            ...(buttonWallet && { buttonWallet: stripRawCss(buttonWallet) }),
            ...(openInApp && {
                openInApp: {
                    ...resolveLocalizableFields(
                        openInApp,
                        ["text"] as const,
                        lang
                    ),
                    ...(openInApp.css && { css: openInApp.css }),
                },
            }),
            ...(postPurchase && {
                postPurchase: {
                    ...resolveLocalizableFields(
                        postPurchase,
                        [
                            "refereeText",
                            "refereeNoRewardText",
                            "referrerText",
                            "referrerNoRewardText",
                            "ctaText",
                            "ctaNoRewardText",
                            "claimCtaText",
                            "badgeText",
                        ] as const,
                        lang
                    ),
                    ...(postPurchase.imageUrl && {
                        imageUrl: postPurchase.imageUrl,
                    }),
                    ...(postPurchase.css && { css: postPurchase.css }),
                },
            }),
            ...(banner && {
                banner: {
                    ...resolveLocalizableFields(
                        banner,
                        [
                            "referralTitle",
                            "referralDescription",
                            "referralCta",
                            "inappTitle",
                            "inappDescription",
                            "inappCta",
                            "pendingTitle",
                            "pendingDescription",
                            "pendingCta",
                        ] as const,
                        lang
                    ),
                    ...(banner.imageUrl && { imageUrl: banner.imageUrl }),
                    ...(banner.css && { css: banner.css }),
                },
            }),
        };
    }
}
