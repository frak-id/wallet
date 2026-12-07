const UNIQUE_VIOLATION = "23505";
const DEADLOCK_DETECTED = "40P01";
const MAX_CAUSE_DEPTH = 3;

/** Drizzle wraps the driver error in a `DrizzleQueryError`, so the SQLSTATE sits on `cause`. */
function hasSqlState(err: unknown, sqlState: string): boolean {
    let current: unknown = err;
    for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
        if (typeof current !== "object" || current === null) return false;
        if ("code" in current && current.code === sqlState) return true;
        current = "cause" in current ? current.cause : null;
    }
    return false;
}

/** Any unique_violation (23505), on any index: callers needing *which* one re-query. */
export function isUniqueViolation(err: unknown): boolean {
    return hasSqlState(err, UNIQUE_VIOLATION);
}

/** True for a Postgres deadlock_detected (SQLSTATE 40P01): the statement was rolled back and can be re-run. */
export function isDeadlock(err: unknown): boolean {
    return hasSqlState(err, DEADLOCK_DETECTED);
}
