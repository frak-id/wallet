import {
    IS_ANDROID,
    IS_IOS,
    IS_TAURI,
    isStandalonePwa,
} from "@frak-labs/app-essentials/utils/platform";
import {
    createPostHogClient,
    type PostHogClient,
    type PostHogEvent,
    type PostHogProperties,
} from "@frak-labs/core-sdk";
import { isInIframe } from "../lib/inApp";
import {
    getHostSessionId,
    getInstallId,
    resolveAnonymousId,
} from "./anonymousId";
import type { AnalyticsGlobalProperties, AnalyticsSurface } from "./types";

const SESSION_STORAGE_KEY = "frak_analytics_session";
const IDENTITY_STORAGE_KEY = "frak_analytics_distinct_id";
const LINK_STORAGE_KEY = "frak_analytics_links";
const PENDING_LIMIT = 100;
const TAURI_ORIGIN =
    /^(?:tauri:\/\/localhost|https?:\/\/tauri\.localhost)(?=[/?#]|$)/;

let client: PostHogClient | undefined;
const pending: ((client: PostHogClient) => void)[] = [];

export function getPlatformInfo() {
    const tauri = IS_TAURI;
    return {
        isTauri: tauri,
        platform: tauri
            ? IS_IOS
                ? "ios"
                : IS_ANDROID
                  ? "android"
                  : "unknown"
            : "web",
    } as const;
}

/** `undefined` without a PostHog stage (`postHogDefines`), in tests and outside a browser. */
function postHogTarget(): { host: string; token: string } | undefined {
    const host = process.env.POSTHOG_HOST;
    const token = process.env.POSTHOG_TOKEN;
    if (typeof window === "undefined" || !host || !token) return;
    return { host, token };
}

export function isAnalyticsEnabled(): boolean {
    return postHogTarget() !== undefined;
}

export function getAnalyticsClient(): PostHogClient | undefined {
    return client;
}

/** Run `operation` now, or once `initAnalytics` creates the client (bounded buffer). */
export function withAnalyticsClient(
    operation: (client: PostHogClient) => void
): void {
    if (client) {
        operation(client);
        return;
    }
    if (!isAnalyticsEnabled() || pending.length >= PENDING_LIMIT) return;
    pending.push(operation);
}

export function capture(event: string, properties?: PostHogProperties): void {
    withAnalyticsClient((target) => target.capture(event, properties));
}

export function getInitProperties(
    forSurface: AnalyticsSurface
): Partial<AnalyticsGlobalProperties> {
    if (typeof window === "undefined") return { surface: forSurface };
    const referrer =
        isInIframe && document.referrer !== "" ? document.referrer : undefined;
    return {
        surface: forSurface,
        isIframe: isInIframe,
        isPwa: isStandalonePwa(),
        iframeReferrer: referrer,
        app_version: process.env.APP_VERSION,
        ...getPlatformInfo(),
    };
}

function walletOrigin(): string {
    return (process.env.FRAK_WALLET_URL ?? "https://wallet.frak.id").replace(
        /\/+$/,
        ""
    );
}

/** `tauri://localhost/x` and `http(s)://tauri.localhost/x` → the public wallet URL. */
export function rewriteTauriUrl(value: unknown): string | undefined {
    if (typeof value !== "string" || !TAURI_ORIGIN.test(value)) return;
    return value.replace(TAURI_ORIGIN, walletOrigin());
}

export function rewriteEvent(event: PostHogEvent): PostHogEvent {
    const properties = event.properties;
    try {
        const currentUrl = rewriteTauriUrl(properties.$current_url);
        if (currentUrl) {
            const url = new URL(currentUrl);
            properties.$current_url = currentUrl;
            properties.$host = url.host;
            properties.$pathname = url.pathname;
        }
        const referrer = rewriteTauriUrl(properties.$referrer);
        if (referrer) {
            properties.$referrer = referrer;
            properties.$referring_domain = new URL(referrer).host;
        }
    } catch {
        // An unparsable URL ships the event unrewritten rather than dropping it.
    }
    return event;
}

/** Create the surface's client once, then replay what was captured before it. */
export function startAnalyticsClient(forSurface: AnalyticsSurface): void {
    const target = postHogTarget();
    if (client || !target) return;
    const isListener = forSurface === "listener";
    client = createPostHogClient({
        ...target,
        anonymousId:
            forSurface === "wallet" ? getInstallId : resolveAnonymousId,
        session: {
            storageKey: SESSION_STORAGE_KEY,
            ...(isListener && { get: getHostSessionId }),
        },
        identityStorageKey:
            forSurface === "wallet" ? IDENTITY_STORAGE_KEY : undefined,
        linkStorageKey: LINK_STORAGE_KEY,
        pageleave: !isListener,
        beforeSend: rewriteEvent,
    });
    client.register(getInitProperties(forSurface));
    for (const operation of pending.splice(0)) operation(client);
}
