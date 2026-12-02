import {
    captureException,
    installGlobalErrorHandlers,
} from "@frak-labs/app-essentials/analytics";
import {
    createPostHogClient,
    getStoredId,
    type PostHogClient,
} from "@frak-labs/core-sdk";

const ANONYMOUS_ID_STORAGE_KEY = "frak_business_analytics_id";
const SESSION_STORAGE_KEY = "frak_business_analytics_session";

let client: PostHogClient | undefined;

/**
 * Personless PostHog client for the dashboard (`surface: "business"`), with
 * the global error handlers reporting `$exception`. No-op without a PostHog
 * stage; returns the existing client when called again.
 */
export function initBusinessAnalytics(): PostHogClient | undefined {
    const host = process.env.BUSINESS_POSTHOG_HOST;
    const token = process.env.BUSINESS_POSTHOG_TOKEN;
    if (client || typeof window === "undefined" || !host || !token) {
        return client;
    }
    const created = createPostHogClient({
        host,
        token,
        // Per-browser, so personless pageviews still count unique visitors.
        anonymousId: () => getStoredId(ANONYMOUS_ID_STORAGE_KEY),
        personless: true,
        session: { storageKey: SESSION_STORAGE_KEY },
        pageleave: true,
    });
    created.register({
        surface: "business",
        app_version: process.env.APP_VERSION,
    });
    installGlobalErrorHandlers((error, source, context) => {
        void captureException(
            created,
            error,
            { source, release: process.env.APP_VERSION, ...context },
            { handled: false }
        );
    });
    client = created;
    return client;
}

export function captureBusinessPageview(): void {
    client?.capturePageview();
}

/** A route error boundary swallows what it renders, so the global handlers never see it. */
export function captureRouteError(error: unknown): void {
    if (!client) return;
    void captureException(
        client,
        error,
        { source: "error_boundary", release: process.env.APP_VERSION },
        { handled: true }
    );
}
