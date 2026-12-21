import { IS_TAURI } from "@frak-labs/app-essentials/utils/platform";
import type { RewardKind } from "@frak-labs/core-sdk";
import { openExternalUrl } from "@frak-labs/wallet-shared/common/utils/openExternalUrl";
import { wordRewardPlaceholders } from "@frak-labs/wallet-shared/common/utils/rewardPhrase";
import {
    buildInstallUrl,
    LazyToaster,
    SharingPage,
    type SharingT,
    useSharingIdentity,
    useSharingPageController,
} from "@frak-labs/wallet-shared/sharing";
import { sessionStore } from "@frak-labs/wallet-shared/stores/sessionStore";
import { Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { useMerchantResolvedConfig } from "@/module/common/hook/useMerchantResolvedConfig";
import { isHostEmbedded } from "@/module/common/utils/hostEmbed";
import { useLinkPurchaseIdentity } from "@/module/sharing/hook/useLinkPurchaseIdentity";
import { useHostBridge } from "@/module/sharing/host/useHostBridge";
import { useActivationParams } from "@/module/sharing/params/fragment";
import type { SharingSearch } from "@/module/sharing/params/table";

/**
 * How this surface leaves the page. The SPA route hands over TanStack Router
 * navigations; the standalone `/sharing` entrypoint has no router and does
 * document navigations instead.
 */
export type SharingNavigation = {
    /** Go to the install page, carrying whichever credential this page holds. */
    toInstall: (params: {
        merchantId?: string;
        // No `clientId`: this page holds no keypair, so it never carries one.
        checkoutToken?: string;
        rewardKind?: RewardKind;
        /** Absolute URL built by `buildInstallUrl`, for surfaces without a router. */
        installUrl: string;
    }) => void;
    /** Go back to the wallet home. */
    toWallet: () => void;
};

/** A bundled `key_ctx` outranks a merchant's base `key`, which may assume a reward. */
function pickOverride(
    translations: Record<string, string>,
    key: string,
    context: unknown,
    bundled: (key: string) => boolean
): string | undefined {
    if (typeof context !== "string") return translations[key];
    const contextKey = `${key}_${context}`;
    return (
        translations[contextKey] ??
        (bundled(contextKey) ? undefined : translations[key])
    );
}

/**
 * The sharing page, minus its param source and its router.
 *
 * Both the wallet SPA route and the standalone `/sharing` entrypoint render
 * this: every decision below is identical on the two surfaces, so keeping one
 * copy is what makes the standalone build a packaging change rather than a
 * behavioural fork.
 */
export function SharingView({
    search,
    navigation,
}: {
    search: SharingSearch;
    navigation: SharingNavigation;
}) {
    // A warmed page is activated by fragment, so per-tap params can arrive after mount.
    const activation = useActivationParams(!!search.embed);
    const {
        merchantId,
        clientId: paramClientId,
        link,
        appName,
        logoUrl,
        products,
        rewardKind,
        currency,
        checkoutToken,
        redirectUrl,
        embed,
        returnScheme,
        sid,
        sdkVersion,
        seedReward,
        shareTitle,
        shareText,
        shareImage,
        state,
        view,
    } = { ...search, ...activation };

    const { i18n, t: liveT } = useTranslation();
    const walletAddress = useStore(sessionStore, (s) => s.session?.address);

    const embedded = isHostEmbedded(embed);
    const warm = state === "warm";

    const { returnToHost, canHandOff } = useHostBridge({
        returnScheme,
        sid,
        warm,
    });

    const clientId = useSharingIdentity({
        merchantId,
        clientId: paramClientId,
        checkoutToken,
        embedded,
    });

    useLinkPurchaseIdentity({
        merchantId,
        checkoutToken,
        enabled: !!walletAddress && !embedded,
    });

    // Branding falls back to the merchant config unless the caller overrode it. `lang` is
    // the page's own: the backend flattens the merchant's tiered overrides to one language,
    // and without it a French device gets the `en` share copy under a French page.
    const { data: config } = useMerchantResolvedConfig({
        merchantId,
        lang: i18n.resolvedLanguage ?? i18n.language,
    });

    // A merchant's overrides are resolved here rather than merged into i18next. Merging needs a
    // per-merchant instance, and `cloneInstance({ forkResourceStore: true })` does not give one:
    // it shares the nested namespace objects, so a deep `addResourceBundle` writes through to
    // the page-lifetime singleton and the next merchant reads the previous one's copy.
    //
    // Only the overridden key skips i18next; everything else goes through `liveT`, keeping the
    // `customized` -> `common` chain and the re-render on a lazily fetched locale. An override
    // is interpolated but not resolved, so a `$t(...)` inside one renders literally.
    // Context follows the listener's order: merchant `key_ctx`, bundled `key_ctx`, merchant `key`.
    const t = useMemo<SharingT>(() => {
        const translations = config?.sdkConfig?.translations;
        if (!translations || Object.keys(translations).length === 0) {
            return liveT;
        }
        const overridden: SharingT = (key, options) => {
            const override = pickOverride(
                translations,
                key,
                options?.context,
                (k) => i18n.exists(k)
            );
            if (typeof override !== "string") return liveT(key, options);
            return i18n.services.interpolator.interpolate(
                wordRewardPlaceholders(override),
                { estimatedRewardPhrase: options?.estimatedReward, ...options },
                i18n.resolvedLanguage ?? i18n.language,
                i18n.options.interpolation ?? {}
            );
        };
        return overridden;
    }, [config?.sdkConfig?.translations, i18n, liveT]);

    // Neither credential travels from here: this page has no SDK keypair, so
    // it can sign no `#p=` proof, and an unprovable `a=` is refused once
    // ensure demands one. Gate 2's `checkoutToken` is the exception. The link
    // is still built without either, or the store CTA behind it goes dead.
    const installUrl = useMemo(() => {
        if (!merchantId) return null;
        return buildInstallUrl({
            merchantId,
            checkoutToken,
            rewardKind,
            currency,
            allowCredentialless: true,
        });
    }, [merchantId, checkoutToken, rewardKind, currency]);

    const controller = useSharingPageController({
        merchantId,
        clientId,
        wallet: walletAddress,
        link,
        products,
        // Same precedence as the SDK: the dashboard currency, then the host's.
        rewardQuery: {
            rewardKind,
            currency: config?.sdkConfig?.currency ?? currency,
        },
        merchant: {
            name: appName ?? config?.sdkConfig?.name ?? config?.name,
            logoUrl: logoUrl ?? config?.sdkConfig?.logoUrl ?? undefined,
        },
        defaultAttribution: config?.sdkConfig?.attribution ?? undefined,
        seedReward,
        shareTitle,
        shareText,
        shareImage,
        source: "sharing_page_wallet",
        installUrl,
        chrome: embedded ? { mode: "none" } : { mode: "full" },
        confirmed: view === "confirmation",
        warm,
        sdkVersion,
        canHandOff,
        t,
        // Not `resolvedLanguage`: it stays "fr" while the English bundle loads on demand.
        locale: i18n.language,
        outcomes: {
            // Handed to the SDK: `navigator.share` does not exist in an Android
            // WebView, and the interaction has to be signed by the SDK keypair.
            share: (data) =>
                returnToHost("share", {
                    title: data.title || undefined,
                    text: data.text || undefined,
                    image: data.imageUrl,
                }),
            // Same reason, but the page carries on afterwards: a host does not
            // re-present it for a copy.
            copy: () => returnToHost("copy"),
            dismiss: async () => {
                // `redirectUrl` is web-only; a native host owns the outcome.
                if (returnToHost("dismiss")) return;
                if (redirectUrl) {
                    if (IS_TAURI) {
                        await openExternalUrl(redirectUrl);
                        navigation.toWallet();
                        return;
                    }
                    window.location.assign(redirectUrl);
                    return;
                }
                navigation.toWallet();
            },
            shareAgain: () => {
                returnToHost("shareAgain");
            },
            install: () => {
                // Parts of the iOS install path cannot run in a web view, so
                // hand control back to the SDK.
                if (returnToHost("install")) return;
                if (!installUrl) return;
                navigation.toInstall({
                    merchantId,
                    checkoutToken,
                    rewardKind,
                    installUrl,
                });
            },
        },
    });

    return (
        <>
            <Suspense fallback={null}>
                <LazyToaster position="top-center" />
            </Suspense>
            <SharingPage {...controller} />
        </>
    );
}
