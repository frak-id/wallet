type PureJs = typeof import("./pureJs");

const UNAVAILABLE = "FrakPureJsUnavailable";

let pending: Promise<PureJs> | null = null;

/** Absent on non-secure pages, where everything goes through the pure-JS chunk. */
export const hasSubtle = (): boolean =>
    typeof crypto !== "undefined" && Boolean(crypto.subtle);

/** The pure-JS crypto chunk. A failed fetch is not cached: the next call retries it. */
export function loadPureJs(): Promise<PureJs> {
    pending ??= import("./pureJs").catch((cause: unknown) => {
        pending = null;
        const error = new Error("[Frak SDK] Pure-JS crypto unavailable", {
            cause,
        });
        error.name = UNAVAILABLE;
        throw error;
    });
    return pending;
}

/** A failed chunk fetch says nothing about the stored key: callers must not clear it. */
export const isPureJsUnavailable = (error: unknown): boolean =>
    error instanceof Error && error.name === UNAVAILABLE;
