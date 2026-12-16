import type { InteractionTypeKey } from "../../constants/interactionTypes";
import type { I18nConfig } from "../config";
import type { ProductDetails } from "../product";
import type { AttributionParams } from "../tracking";
import type { RewardKind } from "./merchantInformation";

/**
 * Product information to display on the sharing page.
 *
 * Extends {@link ProductDetails} so reward selection can consume the same array
 * the product cards render from, without a second parallel array.
 * @group Sharing Page
 */
export type SharingPageProduct = ProductDetails & {
    /**
     * The product title / name.
     *
     * Optional: an entry carrying only scope fields (e.g. `sku`) still drives
     * reward selection, it just renders no product card.
     */
    title?: string;
    /**
     * Optional product image URL
     */
    imageUrl?: string;
    /**
     * Optional product-specific sharing link
     * When provided and the product is selected, this link is used instead of the default sharing link
     */
    link?: string;
    /**
     * Optional `utm_content` value to apply when this product is selected.
     * Falls back to the page-level `attribution.utmContent` when omitted.
     */
    utmContent?: string;
};

/**
 * SDK surface that opened the sharing page, reported on its analytics events.
 * @group Sharing Page
 */
export type SharingPageEntryPoint =
    | "share_button"
    | "post_purchase"
    | "ambassador"
    | "auto_open";

/**
 * Parameters to display the sharing page
 * @group Sharing Page
 * @group RPC Schema
 */
export type DisplaySharingPageParamsType = {
    /**
     * Products to showcase on the sharing page
     * If provided, they will be displayed in a product card section
     */
    products?: SharingPageProduct[];
    /**
     * Optional link override for sharing
     * If not provided, the sharing link will be generated from the current page URL + merchant context
     */
    link?: string;
    /**
     * Opaque per-order token (Shopify's checkout token, or a plugin equivalent).
     * Lets the sharing page derive an identity from the order when the caller's
     * own `clientId` is missing, so the install CTA still carries a credential.
     */
    checkoutToken?: string;
    /**
     * Optional attribution overrides for the outbound sharing URL.
     *
     * When provided (even as an empty object), Frak adds `utm_source=frak` alongside
     * `fCtx`; every other param (`utm_medium`, `utm_campaign`, `utm_content`,
     * `utm_term`, `via`, `ref`) is added only when you or the merchant's resolved
     * config supplies it. Existing UTMs on the base URL are preserved (gap-fill).
     * Set this to `null` to disable attribution params entirely (only `fCtx` is added).
     *
     * @default {} — defaults applied
     */
    attribution?: AttributionParams | null;
    /**
     * Optional metadata overrides for the sharing page
     */
    metadata?: {
        /**
         * Logo override for the sharing page header
         */
        logo?: string;
        /**
         * Link to the homepage of the calling website
         */
        homepageLink?: string;
        /**
         * The target interaction behind this sharing page
         */
        targetInteraction?: InteractionTypeKey;
        /**
         * The kind of order behind this sharing page, so it advertises the same
         * campaign as the surface that opened it
         */
        rewardKind?: RewardKind;
        /**
         * The SDK surface that opened this sharing page, for analytics only
         */
        entryPoint?: SharingPageEntryPoint;
        /**
         * i18n overrides for the sharing page
         */
        i18n?: I18nConfig;
    };
};

/**
 * Result of the sharing page display
 * @group Sharing Page
 * @group RPC Schema
 */
export type DisplaySharingPageResultType = {
    /**
     * The action the user took
     * - "shared": User used the native share dialog
     * - "copied": User copied the link to clipboard
     * - "dismissed": User dismissed the sharing page without acting
     */
    action: "shared" | "copied" | "dismissed";
    /**
     * The install URL for the Frak app
     * Can be used as a fallback to redirect the user to the install page
     * from the merchant's top-level page (e.g. via `window.location.href`)
     */
    installUrl?: string;
};
