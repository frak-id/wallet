import type { ParseKeys, TFunction } from "i18next";

/**
 * Extract a readable message from an Eden error payload. The canonical
 * `t.ErrorResponse` shape emitted by every backend `HttpError` is
 * `{ success: false, code, error: <human message> }` — the message lives in
 * the `error` field, not `message`.
 *
 * Also handles an already-unwrapped `Error` (top-level `message`): our hooks
 * throw `new AuthError(extractAuthErrorMessage(...), code)`, so display sites
 * that call this again on the react-query error must surface that message
 * (e.g. the `OTP_THROTTLED` "Retry in Ns" text) instead of the generic
 * fallback.
 */
export function extractAuthErrorMessage(
    error: unknown,
    fallback: string
): string {
    if (typeof error === "string") return error;
    return messageFromEdenValue(error) ?? messageFromError(error) ?? fallback;
}

/** The Eden error payload (`{ value: … }`) carrying an HttpError body. */
function messageFromEdenValue(error: unknown): string | undefined {
    if (!error || typeof error !== "object" || !("value" in error)) return;
    const { value } = error as { value: unknown };
    if (typeof value === "string") return value;
    if (!value || typeof value !== "object") return;
    const { error: errorField, message } = value as {
        error?: unknown;
        message?: unknown;
    };
    if (typeof errorField === "string") return errorField;
    // Non-HttpError payloads (e.g. Elysia validation) carry `message`.
    if (typeof message === "string") return message;
    return undefined;
}

/**
 * A plain `Error` (or any object carrying a non-empty `message`) — the message
 * was already extracted upstream when the error was thrown (our hooks throw
 * `new AuthError(extractAuthErrorMessage(...), code)`), so a re-extraction at
 * the display site must surface it (e.g. the `OTP_THROTTLED` "Retry in Ns"
 * text).
 */
function messageFromError(error: unknown): string | undefined {
    if (!error || typeof error !== "object" || !("message" in error)) return;
    const { message } = error as { message?: unknown };
    if (typeof message === "string" && message.length > 0) return message;
    return undefined;
}

/**
 * Extract the typed error `code` from an Eden error payload (the
 * `t.ErrorResponse` shape `{ success, code, error }`), when present. Lets
 * the UI map a specific backend code (e.g. `EMAIL_TAKEN`) to a translated
 * message instead of echoing the raw English backend string (§2.1).
 */
export function extractAuthErrorCode(error: unknown): string | undefined {
    if (error && typeof error === "object" && "value" in error) {
        const { value } = error as { value: unknown };
        if (value && typeof value === "object" && "code" in value) {
            const { code } = value as { code: unknown };
            if (typeof code === "string") return code;
        }
    }
    return undefined;
}

/** Error carrying the backend's typed `code` and HTTP `status` so callers can map it (§2.1). */
export class AuthError extends Error {
    readonly code?: string;
    readonly status?: number;
    constructor(message: string, code?: string, status?: number) {
        super(message);
        this.name = "AuthError";
        this.code = code;
        this.status = status;
    }
}

/** Wrap an Eden error. An unreachable backend arrives as status 503 with the fetch `TypeError` as value. */
export function toAuthError(
    error: { status: number; value: unknown },
    fallback: string
): AuthError {
    return new AuthError(
        extractAuthErrorMessage(error, fallback),
        extractAuthErrorCode(error),
        error.status
    );
}

/** The backend answered and refused the input, so the user can fix it. Rate limits and outages are not that. */
export function isRejectedInput(error: unknown): boolean {
    if (!(error instanceof AuthError) || error.status === undefined) {
        return false;
    }
    return error.status >= 400 && error.status < 500 && error.status !== 429;
}

/** `rejectedKey` when the user can fix the input, the generic outage message otherwise. */
export function authFailureKey<K extends string>(
    error: unknown,
    rejectedKey: K
): K | "errors.auth.unavailable" {
    return isRejectedInput(error) ? rejectedKey : "errors.auth.unavailable";
}

/** Seconds parsed out of an `OTP_THROTTLED` "Retry in Ns" backend message. */
function otpRetrySeconds(error: unknown): number | undefined {
    const match = extractAuthErrorMessage(error, "").match(
        /Retry in (\d+)\s*s/i
    );
    return match ? Number(match[1]) : undefined;
}

/**
 * Globally-unambiguous backend `code` → i18n key. Codes whose wording depends
 * on the flow (e.g. `STEP_UP_REQUIRED` in link-wallet) belong in the caller's
 * `overrides` instead. `OTP_THROTTLED` is special-cased in `authErrorMessage`
 * for its `{{seconds}}` interpolation.
 */
const BASE_CODE_KEYS: Record<string, ParseKeys> = {
    INVALID_TWO_FACTOR_CODE: "errors.auth.invalidTwoFactorCode",
    INVALID_TWO_FACTOR_PROOF: "errors.auth.invalidTwoFactorProof",
    INVALID_METHOD: "errors.auth.invalidMethod",
    INVALID_CODE: "errors.auth.invalidCode",
};

/**
 * Map a backend auth error `code` to a translated, user-facing message,
 * falling back to the (already translated) `fallback` for unknown codes. This
 * keeps the raw English backend strings from leaking into the localized UI
 * (§2.1). Requires the throwing hook to preserve the code (throw `AuthError`,
 * not a plain `Error`).
 *
 * `overrides` maps flow-specific codes (or re-maps base codes) to i18n keys,
 * checked before the shared registry — declare them next to the flow they
 * belong to.
 */
export function authErrorMessage(
    error: unknown,
    t: TFunction,
    fallback: string,
    overrides?: Record<string, ParseKeys>
): string {
    const code =
        error instanceof AuthError ? error.code : extractAuthErrorCode(error);
    if (!code) return extractAuthErrorMessage(error, fallback);

    if (code === "OTP_THROTTLED" && !overrides?.[code]) {
        const seconds = otpRetrySeconds(error);
        return seconds !== undefined
            ? t("errors.auth.otpThrottled", { seconds })
            : extractAuthErrorMessage(error, fallback);
    }

    const key = overrides?.[code] ?? BASE_CODE_KEYS[code];
    return key ? t(key) : extractAuthErrorMessage(error, fallback);
}
