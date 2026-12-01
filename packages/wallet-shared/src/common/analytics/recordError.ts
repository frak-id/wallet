import {
    captureException,
    isGlobalErrorSource,
} from "@frak-labs/app-essentials/analytics";
import { type ApiError, asApiError } from "../api/errors";
import { capture, getPlatformInfo, isAnalyticsEnabled } from "./client";
import type { AppErrorSource } from "./events";

const exceptionTarget = { capture };

/** `source` defaults to "manual"; `context` lands on the `$exception` event. */
export type RecordErrorOptions = {
    source?: AppErrorSource;
    context?: Record<string, unknown>;
};

/**
 * Normalise an unknown thrown value into a real `Error` instance.
 * Mirrors the pattern used by `extractAuthError` in `index.ts` but keeps
 * the original error stack when available.
 */
function toError(err: unknown): Error {
    if (err instanceof Error) return err;
    if (typeof err === "string") return new Error(err);
    try {
        return new Error(JSON.stringify(err));
    } catch {
        return new Error(String(err));
    }
}

/** Eden builds its message with `value + ""`, so a JSON body reads "[object Object]". */
function describeApiError(apiError: ApiError, err: unknown): Error {
    const error = toError(err);
    const body = apiError.value;
    if (!body) return error;
    const message =
        (typeof body.error === "string" && body.error) ||
        (typeof body.code === "string" && body.code) ||
        `HTTP ${apiError.status}`;
    return new Error(message, { cause: error });
}

/**
 * Report a runtime error as a PostHog `$exception`. Safe from anywhere: a
 * no-op without analytics, buffered before `initAnalytics`, and building the
 * exception list can never throw back into the caller.
 */
export function recordError(
    err: unknown,
    options: RecordErrorOptions = {}
): void {
    const apiError = asApiError(err);
    const error = apiError ? describeApiError(apiError, err) : err;
    const { source = "manual", context } = options;

    // Dev-tools visibility: `vite-plugin-remove-console` strips it from production.
    console.error(`[recordError:${source}]`, error, context);
    if (!isAnalyticsEnabled()) return;

    void captureException(
        exceptionTarget,
        error,
        {
            source,
            release: process.env.APP_VERSION,
            ...(apiError && {
                http_status: apiError.status,
                ...(apiError.value?.code && {
                    error_code: apiError.value.code,
                }),
            }),
            ...getPlatformInfo(),
            ...context,
        },
        { handled: !isGlobalErrorSource(source) }
    );
}
