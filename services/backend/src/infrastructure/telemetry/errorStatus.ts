/** Map Elysia's error `code` to an HTTP status. */
function codeToStatus(code: string): number {
    switch (code) {
        case "NOT_FOUND":
            return 404;
        case "VALIDATION":
            return 422;
        case "PARSE":
        case "INVALID_COOKIE_SIGNATURE":
            return 400;
        default:
            return 500;
    }
}

/**
 * Resolve the status at error time. `set.status` is unreliable here (Elysia
 * writes framework statuses like 404 only AFTER onError runs), so prefer an
 * explicit `error.status`, then the error `code`, then any already-set status.
 */
export function errorStatus(
    code: string | number,
    error: unknown,
    set: { status?: number | string }
): number {
    const errStatus = (error as { status?: unknown }).status;
    if (typeof errStatus === "number") return errStatus;
    if (typeof code === "string" && code !== "UNKNOWN")
        return codeToStatus(code);
    if (typeof set.status === "number" && set.status >= 400) return set.status;
    return 500;
}
