import { installGlobalErrorHandlers } from "@frak-labs/app-essentials/analytics";
import type { PostHogProperties } from "@frak-labs/core-sdk";
import type { Session } from "../../types/Session";
import { rememberHostAnonymousId, rememberHostSessionId } from "./anonymousId";
import {
    capture,
    getPlatformInfo,
    startAnalyticsClient,
    withAnalyticsClient,
} from "./client";
import { crashlytics } from "./crashlytics";
import { startIdentity, syncWallet } from "./identity";
import { recordError } from "./recordError";
import type { AnalyticsGlobalProperties, AnalyticsSurface } from "./types";

let errorHandlersInstalled = false;

export function updateGlobalProperties(
    properties: Partial<AnalyticsGlobalProperties>
) {
    withAnalyticsClient((client) => client.register(properties));
}

/**
 * Create the surface's PostHog client, register the baseline super properties,
 * install the global error handlers and start following the session wallet.
 * `hostAnonymousId` / `hostSessionId` come from the host that opened the surface.
 */
export function initAnalytics(
    surface: AnalyticsSurface,
    {
        hostAnonymousId,
        hostSessionId,
    }: { hostAnonymousId?: string | null; hostSessionId?: string | null } = {}
) {
    rememberHostAnonymousId(hostAnonymousId);
    rememberHostSessionId(hostSessionId);
    void crashlytics?.setKey("platform", getPlatformInfo().platform);
    void crashlytics?.setKey("surface", surface);
    if (process.env.APP_VERSION && crashlytics)
        void crashlytics.setKey("app_version", process.env.APP_VERSION);

    startAnalyticsClient(surface);
    if (!errorHandlersInstalled) {
        errorHandlersInstalled = true;
        installGlobalErrorHandlers((error, source, context) =>
            recordError(error, { source, context })
        );
    }
    startIdentity();
}

/** Borrow the SDK's session when it arrives after boot (`resolved-config`). */
export function setHostSessionId(id?: string | null) {
    rememberHostSessionId(id);
}

/** Send `$pageview` for the current URL (wallet routes, standalone boot). */
export function capturePageview(properties?: PostHogProperties) {
    withAnalyticsClient((client) => client.capturePageview(properties));
}

/** Set on the person, buffered by the client until the user is identified. */
export function setInstallSource(source: string) {
    void crashlytics?.setKey("install_source", source);
    withAnalyticsClient((client) =>
        client.setPersonProperties({ install_source: source })
    );
}

/**
 * Identify the authenticated wallet's identity group and emit `user_logged_in`.
 * Callers emit the domain `${event}_completed` themselves, with their `flow_id`.
 */
export function identifyAuthenticatedUser(session: Omit<Session, "token">) {
    // No-op when `sessionStore` already carries this wallet, which is the usual case.
    syncWallet(session);
    capture("user_logged_in");
}
