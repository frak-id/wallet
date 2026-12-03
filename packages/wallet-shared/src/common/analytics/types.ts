import type { Address } from "viem";

/**
 * Which build emitted the event. `wallet_standalone` is `sharing.html` /
 * `install.html`, which a native host opens as a full page load — the SPA
 * route renders the same views and is otherwise indistinguishable.
 */
export type AnalyticsSurface = "wallet" | "wallet_standalone" | "listener";

/** Super properties registered on every event of the surface's client. */
export type AnalyticsGlobalProperties = {
    // On the person too once identified; the person id is the identity group
    wallet?: Address;
    // Environment (compile-time / once-per-session)
    surface: AnalyticsSurface;
    isIframe: boolean;
    isPwa: boolean;
    isTauri?: boolean;
    platform?: "ios" | "android" | "web" | "unknown";
    // The partner page that opened the iframe; `$referrer` can be another site
    iframeReferrer?: string;
    // Partner-site URL the iframe is resolving against
    contextUrl?: string;
    /** Global rather than per-event so every modal, auth and onboarding step is attributable. */
    merchant_id?: string;
    app_version?: string;
    /** SDK `clientId` on the partner origin, joining listener and SDK events. */
    sdk_anonymous_id?: string;
};
