import type { AttributionDefaults } from "./tracking";

/**
 * All the currencies available
 * @category Config
 */
export type Currency = "eur" | "usd" | "gbp";

/**
 * All the languages available
 * @category Config
 */
export type Language = "fr" | "en";

/**
 * The environment the SDK talks to.
 *
 * Either a named stage, or an explicit origin pair for local development and
 * one-off setups. Both origins are always stated together — the backend is
 * never guessed from the wallet url.
 *
 * @example
 * ```ts
 * const env: FrakEnvironment = "dev";
 * const local: FrakEnvironment = {
 *     wallet: "https://localhost:3000",
 *     backend: "https://localhost:3030",
 * };
 * ```
 *
 * @category Config
 */
export type FrakEnvironment =
    | "prod"
    | "dev"
    | { wallet: string; backend: string };

/**
 * Configuration for the Frak Wallet SDK
 * @category Config
 */
export type FrakWalletSdkConfig = {
    /**
     * The environment to run against.
     * @defaultValue "prod"
     */
    env?: FrakEnvironment;
    /**
     * Some metadata about your implementation of the Frak SDK
     */
    metadata: {
        /**
         * Your application name (will be displayed in a few modals and in SSO)
         */
        name?: string;
        /**
         * Your merchant ID from the Frak dashboard (UUID format). Optional: the SDK looks it up from your domain.
         * Setting it lets rewards start loading before that lookup returns on a first visit,
         * and is used if the lookup fails.
         */
        merchantId?: string;
        /**
         * Language to display in the modal
         * If undefined, will default to the browser language
         */
        lang?: Language;
        /**
         * The currency to display in the modal
         * @defaultValue `"eur"`
         */
        currency?: Currency;
        /**
         * The logo URL that will be displayed in a few components
         */
        logoUrl?: string;
        /**
         * The homepage link that could be displayed in a few components
         */
        homepageLink?: string;
    };
    /**
     * Some customization for the modal
     */
    customizations?: {
        /**
         * Custom CSS styles to apply to the modals and components
         */
        css?: `${string}.css`;
        /**
         * Custom i18n configuration for the modal
         */
        i18n?: I18nConfig;
    };
    /**
     * The domain name of your application
     * @defaultValue window.location.host
     */
    domain?: string;
    /**
     * Wait for backend config before rendering components.
     * When true (default), components show a spinner until backend config is resolved.
     * When false, components render immediately with SDK static config / HTML attributes.
     * @defaultValue true
     */
    waitForBackendConfig?: boolean;
    /**
     * Default attribution params (UTM / via / ref) appended to outbound
     * sharing URLs. Per-call `displaySharingPage` overrides win, then backend
     * config, then this SDK-level default. `utm_content` is intentionally
     * excluded — it is per-content/per-product, never a merchant-wide default.
     */
    attribution?: AttributionDefaults;
    /**
     * Preload specific UI views inside the listener iframe for better UX.
     * Default: ["sharing"]
     */
    preload?: ListenerPreloadOption[];
    /**
     * Floating reminder shown only to a visitor who earned a reward here and has not
     * linked a Frak wallet yet. On unless this or the merchant dashboard turns it off.
     */
    rewardReminder?: {
        /** @defaultValue true */
        enabled?: boolean;
        /** @defaultValue "left" */
        position?: "left" | "right";
    };
};

/**
 * Custom i18n configuration for the modal
 *  See [i18next json format](https://www.i18next.com/misc/json-format#i18next-json-v4)
 *
 * Available variables
 *  - `{{ productName }}` : The name of your website (`metadata.name`)
 *  - `{{ productOrigin }}` : The origin url of your website
 *  - `{{ estimatedReward }}` : The estimated reward for the user (based on the specific `targetInteraction` you can specify, or the max referrer reward if no target interaction is specified). For a subscription plan the SDK adds "up to" or "from" itself, so do not write it before the variable
 *
 * Plan wording, `{{ estimatedRewardPhrase }}` and the `_plan` key variants: see "Subscription rewards" in the `@frak-labs/components` README.
 *
 * Context of the translation [see i18n context](https://www.i18next.com/translation-function/context)
 *  - For modal display, the key of the final action (`reward` or undefined); `rewardPlan` instead of `reward` for a subscription plan
 *
 * @example
 * ```ts
 * // Multi language config
 * const multiI18n = {
 *  fr: {
 *      "sdk.modal.title": "Titre de modal",
 *      "sdk.modal.description": "Description de modal, avec {{ estimatedReward }} de gains possible",
 *  },
 *  en: {
 *      "sdk.modal.title": "Modal title",
 *      "sdk.modal.description": "Modal description, with {{ estimatedReward }} of gains possible",
 *  }
 * }
 *
 * // Single language config
 * const singleI18n = {
 *      "sdk.modal.title": "Modal title",
 *      "sdk.modal.description": "Modal description, with {{ estimatedReward }} of gains possible",
 * }
 * ```
 *
 * @category Config
 */
export type I18nConfig =
    | Record<Language, LocalizedI18nConfig>
    | LocalizedI18nConfig;

/**
 * Options for preloading the listener UI
 * @category Config
 */
export type ListenerPreloadOption = "modal" | "sharing";

/**
 * A localized i18n config (inline objects only, never a URL)
 * @category Config
 */
export type LocalizedI18nConfig = { [key: string]: string };
