import type { I18nConfig } from "../config";
import type { ResolvedSdkConfig } from "../resolvedConfig";
import type { MerchantReward } from "../rpc/merchantInformation";

/**
 * Event related to the iframe lifecycle
 * @ignore
 */
export type ClientLifecycleEvent =
    | CustomCssEvent
    | CustomI18nEvent
    | RestoreBackupEvent
    | HearbeatEvent
    | SsoRedirectCompleteEvent
    | DeepLinkFailedEvent
    | ResolvedConfigEvent
    | MerchantRewardsEvent;

type MerchantRewardsEvent = {
    clientLifecycle: "merchant-rewards";
    /** Rewards the page already fetched, so the listener skips its own request. */
    data: {
        merchantId: string;
        rewards: MerchantReward[];
        fetchedAt: number;
    };
};

type CustomCssEvent = {
    clientLifecycle: "modal-css";
    data: { cssLink: string };
};

type CustomI18nEvent = {
    clientLifecycle: "modal-i18n";
    data: { i18n: I18nConfig };
};

type RestoreBackupEvent = {
    clientLifecycle: "restore-backup";
    data: { backup: string };
};

type HearbeatEvent = {
    clientLifecycle: "heartbeat";
    data?: never;
};

type SsoRedirectCompleteEvent = {
    clientLifecycle: "sso-redirect-complete";
    data: { compressed: string };
};

type DeepLinkFailedEvent = {
    clientLifecycle: "deep-link-failed";
    data: { originalUrl: string };
};

type ResolvedConfigEvent = {
    clientLifecycle: "resolved-config";
    data: {
        merchantId: string;
        /** The domain the backend resolved this config for */
        domain: string;
        /** All domains registered for this merchant (for domain proof) */
        allowedDomains: string[];
        /** Full URL of the parent page (for interaction tracking) */
        sourceUrl: string;
        /**
         * Pending merge token extracted from URL (?fmt= parameter).
         * When present, listener should execute identity merge in background.
         */
        pendingMergeToken?: string;
        /**
         * Persistent per-origin anonymous id generated on the partner site
         * (SDK-side localStorage). The listener uses it as its anonymous
         * PostHog `distinct_id`, so SDK and listener events share one funnel.
         */
        sdkAnonymousId?: string;
        /** The SDK's merchant-page PostHog session, reused by the listener as `$session_id`. */
        sdkSessionId?: string;
        /**
         * Proof of possession for `sdkAnonymousId`, produced on the
         * merchant origin. Opaque to the listener — forwarded verbatim to
         * the backend, never interpreted here.
         *
         * Two named, domain-separated proofs, not one blob: collapsing them
         * would let a proof harvested from a leakier channel (the install
         * URL) be replayed against a more sensitive one (merge).
         */
        sdkIdentity?: {
            anonymousId: string;
            proofs: {
                /** `frak-merge-v1`, binds SHA-256(mergeToken). Redeems a merge token. */
                merge?: string;
                /** `frak-merge-v1`, empty binding. Mints one at `/merge/initiate`. */
                mergeSource?: string;
                /** `frak-install-v1` — binds merchantId only. */
                install?: string;
            };
        };
        sdkConfig?: ResolvedSdkConfig;
    };
};
