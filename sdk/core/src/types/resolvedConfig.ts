import type { Currency, Language } from "./config";
import type { RewardKind } from "./rpc/merchantInformation";
import type { AttributionDefaults } from "./tracking";

/**
 * Response from the merchant resolve endpoint
 * @category Config
 */
export type MerchantConfigResponse = {
    merchantId: string;
    name: string;
    domain: string;
    allowedDomains: string[];
    sdkConfig?: ResolvedSdkConfig;
};

/**
 * Resolved placement config from backend
 * Translations already flattened: default + lang-specific merged into one record
 * @category Config
 */
export type ResolvedPlacement = {
    /** Per-component configuration within this placement */
    components?: {
        buttonShare?: {
            text?: string;
            noRewardText?: string;
            /**
             * Which UI the share button opens. Wire type: the backend still
             * emits `"embedded-wallet"` and `"share-modal"` for some merchant
             * configs, and the SDK routes both to the sharing page.
             */
            clickAction?: "embedded-wallet" | "share-modal" | "sharing-page";
            css?: string;
        };
        /**
         * Embedded-wallet button config. The backend still emits the whole
         * object, but `<frak-button-wallet>` only reads `position`.
         */
        buttonWallet?: {
            position?: "right" | "left";
            css?: string;
        };
        openInApp?: {
            text?: string;
            css?: string;
        };
        postPurchase?: {
            badgeText?: string;
            refereeText?: string;
            refereeNoRewardText?: string;
            referrerText?: string;
            referrerNoRewardText?: string;
            ctaText?: string;
            ctaNoRewardText?: string;
            /** Referee without a linked wallet: the claim button. Supports `{REWARD}`. */
            claimCtaText?: string;
            /** Custom illustration URL replacing the built-in gift icon. */
            imageUrl?: string;
            css?: string;
        };
        banner?: {
            referralTitle?: string;
            referralDescription?: string;
            referralCta?: string;
            inappTitle?: string;
            inappDescription?: string;
            inappCta?: string;
            /** Pending mode: a visitor with an unclaimed reward. Supports `{REWARD}`, `{DAYS}`, `{DATE}`. */
            pendingTitle?: string;
            pendingDescription?: string;
            pendingCta?: string;
            /** Custom illustration URL replacing the built-in gift icon. */
            imageUrl?: string;
            css?: string;
        };
        /** Store-wide only: the auto-mounted `<frak-reward-reminder>` never reads a placement's entry. */
        rewardReminder?: {
            /** `false` hides it for every visitor, whatever the SDK config says. */
            enabled?: boolean;
            position?: "left" | "right";
            /** Supports `{REWARD}`, `{DAYS}`, `{DATE}`, `{BRAND}`. */
            title?: string;
            description?: string;
            cta?: string;
            css?: string;
        };
        /** Store-wide only: `<frak-ambassador>` never reads a placement's entry. */
        ambassador?: {
            heroTitle?: string;
            heroLede?: string;
            heroRewardCaption?: string;
            heroCtaLabel?: string;
            rewardHeading?: string;
            rewardLede?: string;
            rewardCtaLabel?: string;
            referralCtaLabel?: string;
            faq1Question?: string;
            faq1Answer?: string;
            faq2Question?: string;
            faq2Answer?: string;
            faq3Question?: string;
            faq3Answer?: string;
            faq4Question?: string;
            faq4Answer?: string;
            faq5Question?: string;
            /** Plain text replacing the whole answer, inline Frak link included. */
            faq5Answer?: string;
            /** Explorer main image when the merchant chose none; absent means no photo. */
            heroImageUrl?: string;
            /** `#rrggbb` accent for the page's buttons; absent keeps the sampled theme. */
            accentColor?: string;
        };
    };
    targetInteraction?: string;
    rewardKind?: RewardKind;
    /** Already flattened: default + lang-specific merged into one record */
    translations?: Record<string, string>;
    /** Global placement CSS (applied to modals/listener) */
    css?: string;
};

/**
 * Resolved SDK config from backend `/resolve` endpoint
 * Language resolution and translation merging already applied
 * @category Config
 */
export type ResolvedSdkConfig = {
    name?: string;
    logoUrl?: string;
    homepageLink?: string;
    currency?: Currency;
    lang?: Language;
    /** When true, all SDK components should be hidden */
    hidden?: boolean;
    css?: string;
    translations?: Record<string, string>;
    placements?: Record<string, ResolvedPlacement>;
    /** Global component defaults (used when no placement override exists) */
    components?: ResolvedPlacement["components"];
    /**
     * Default attribution params applied when building outbound sharing URLs.
     * Per-call overrides win over these backend defaults; `utm_content` is
     * intentionally excluded (per-content/per-product, never a merchant default).
     */
    attribution?: AttributionDefaults;
};

/**
 * Internal SDK config store state
 * Merged config: backend > SDK static > defaults
 * Components subscribe to this reactively
 * @category Config
 */
export type SdkResolvedConfig = {
    /** Whether the backend config has been resolved */
    isResolved: boolean;

    /** Merchant ID from resolution */
    merchantId: string;

    /** Domain returned by the resolve endpoint */
    domain?: string;

    /** Domains allowed for this merchant (used by iframe trust check) */
    allowedDomains?: string[];

    /** Whether the resolve returned a backend sdkConfig object */
    hasRawSdkConfig?: boolean;

    /** Merged metadata fields */
    name?: string;
    logoUrl?: string;
    homepageLink?: string;
    lang?: Language;
    currency?: Currency;

    /** When true, all SDK components should be hidden */
    hidden?: boolean;

    /** Global CSS from backend config (passed to iframe) */
    css?: string;

    /** Global translations (for reference / component fallback) */
    translations?: Record<string, string>;

    /** Named placements (keyed by placement ID) */
    placements?: Record<string, ResolvedPlacement>;

    /** Global component defaults (fallback for placement-level overrides) */
    components?: ResolvedPlacement["components"];

    /** Merged attribution defaults: backend > SDK static config */
    attribution?: AttributionDefaults;
};
