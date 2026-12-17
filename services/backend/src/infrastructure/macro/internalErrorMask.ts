import { STATUS_CODES } from "node:http";
import {
    Elysia,
    ElysiaCustomStatusResponse,
    InvalidCookieSignature,
    InvalidFileType,
    NotFoundError,
    ParseError,
    ValidationError,
} from "elysia";

export const INTERNAL_ERROR_BODY = "Internal Server Error";

const ELYSIA_ERRORS = [
    ValidationError,
    NotFoundError,
    ParseError,
    InvalidCookieSignature,
    InvalidFileType,
];

/**
 * Errors whose body was written for the client: `status()`, Elysia's own, and
 * `toResponse` ones. A `t.Transform` decoder must throw `ValidationError` to stay a 422.
 */
function hasDeliberateBody(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    if (error instanceof ElysiaCustomStatusResponse) return true;
    if (ELYSIA_ERRORS.some((elysiaError) => error instanceof elysiaError)) {
        return true;
    }
    return "toResponse" in error && typeof error.toResponse === "function";
}

function maskedStatus(error: unknown): number {
    const status =
        typeof error === "object" && error !== null && "status" in error
            ? error.status
            : undefined;
    return typeof status === "number" && status >= 400 && status <= 599
        ? status
        : 500;
}

/**
 * Replaces the body of every error not written for the client: Elysia would
 * otherwise echo its message (Drizzle SQL and params, viem RPC URLs and keys).
 * Must be mounted after every `onError` that logs or reports the real error:
 * returning a body here stops the hooks registered after it.
 */
export const internalErrorMask = new Elysia({
    name: "Middleware.internalErrorMask",
}).onError({ as: "global" }, ({ error, set }) => {
    if (hasDeliberateBody(error)) return;
    const status = maskedStatus(error);
    set.status = status;
    return STATUS_CODES[status] ?? INTERNAL_ERROR_BODY;
});
