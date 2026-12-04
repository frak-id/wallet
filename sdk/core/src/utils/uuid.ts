export const UUID_RE: RegExp =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hyphenated UUID shape (8-4-4-4-12 hex digits, any case, any version). */
export function isUuid(value: unknown): value is string {
    return typeof value === "string" && UUID_RE.test(value);
}
