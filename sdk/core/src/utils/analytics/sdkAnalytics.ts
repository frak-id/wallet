import { getClientId } from "../../config/clientId";
import {
    createPostHogClient,
    type PostHogClient,
    uuidv7,
} from "./postHogClient";

/**
 * What an SDK client exposes of the page's analytics client.
 * @ignore
 */
export type SdkAnalytics = Pick<
    PostHogClient,
    "capture" | "register" | "flush" | "distinctId" | "sessionId"
>;

const SDK_SESSION_STORAGE_KEY = "frak_sdk_session";

let shared: { client: PostHogClient; users: number } | undefined;
let pageAnonymousId: string | undefined;

/**
 * The page's SDK analytics client, built on first use, or `undefined` when the
 * build carries no PostHog project or the page sits on a reserved `.invalid`
 * host (npm scanners run each release under one). Personless: merchant-page
 * events are never identified, the listener joins them to a person.
 * @ignore
 */
export function getSdkAnalytics(): PostHogClient | undefined {
    if (shared) return shared.client;
    if (!process.env.POSTHOG_HOST || !process.env.POSTHOG_TOKEN) {
        return undefined;
    }
    if (
        typeof window !== "undefined" &&
        window.location.hostname.endsWith(".invalid")
    ) {
        return undefined;
    }
    const client = createPostHogClient({
        host: process.env.POSTHOG_HOST,
        token: process.env.POSTHOG_TOKEN,
        anonymousId: () => {
            const clientId = getClientId();
            if (clientId) return clientId;
            pageAnonymousId ??= uuidv7();
            return pageAnonymousId;
        },
        personless: true,
        session: { storageKey: SDK_SESSION_STORAGE_KEY },
    });
    client.register({ sdk_version: process.env.SDK_VERSION });
    shared = { client, users: 0 };
    return client;
}

/**
 * Hold the page's analytics client for one `FrakClient`. The last `release`
 * closes it, and the next client builds a new one on the same session.
 * @ignore
 */
export function acquireSdkAnalytics(): {
    analytics: PostHogClient | undefined;
    release: () => void;
} {
    const analytics = getSdkAnalytics();
    const holder = shared;
    if (!analytics || !holder) return { analytics, release: () => {} };
    holder.users++;
    let released = false;
    return {
        analytics,
        release: () => {
            if (released) return;
            released = true;
            holder.users--;
            if (holder.users > 0 || shared !== holder) return;
            shared = undefined;
            holder.client.close();
        },
    };
}
