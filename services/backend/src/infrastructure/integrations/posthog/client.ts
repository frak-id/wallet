import { log } from "@backend-infrastructure/external/logger";
import { PostHog } from "posthog-node";

let client: PostHog | null | undefined;

function createPostHog(): PostHog | null {
    const token = process.env.POSTHOG_TOKEN;
    const host = process.env.POSTHOG_HOST;
    if (!token || !host) return null;
    const posthog = new PostHog(token, {
        host,
        // Every backend event would otherwise geolocate to the cluster.
        disableGeoip: true,
    });
    posthog.on("error", (err) => log.warn({ err }, "PostHog send failed"));
    return posthog;
}

/** The server-side PostHog client, or `null` when `POSTHOG_TOKEN` or `POSTHOG_HOST` is unset. */
export function getPostHog(): PostHog | null {
    if (client === undefined) client = createPostHog();
    return client;
}

/** Drain queued events on process exit; never rejects. */
export async function shutdownPostHog(timeoutMs = 5_000): Promise<void> {
    if (!client) return;
    try {
        await client.shutdown(timeoutMs);
    } catch (err) {
        log.warn({ err }, "PostHog shutdown failed");
    }
}
