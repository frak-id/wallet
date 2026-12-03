import { capture } from "./client";
import type { EventMap } from "./events";

/**
 * Typed capture: call sites get autocomplete on event names and compile-time
 * checks on properties. Module-level so stores and plain utilities can emit.
 */
export function trackEvent<K extends keyof EventMap>(
    event: K,
    properties?: EventMap[K]
): void {
    capture(event as string, properties as Record<string, unknown> | undefined);
}
