import type { FrakClient } from "../../types";
import type { SdkEventMap } from "./events";

/**
 * Track an analytics event through the client's PostHog capture client.
 * Fire-and-forget: the capture client swallows its own errors.
 *
 * @param client - The Frak client, or anything carrying its `analytics` (no-op if undefined)
 * @param event - Typed event name from the SDK event map
 * @param properties - Typed properties for the given event
 */
export function trackEvent<K extends keyof SdkEventMap>(
    client: Pick<FrakClient, "analytics"> | undefined,
    event: K,
    properties?: SdkEventMap[K]
): void {
    client?.analytics?.capture(
        event as string,
        properties as Record<string, unknown> | undefined
    );
}
