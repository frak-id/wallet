import type { ErrorPropertiesBuilder } from "@posthog/core/error-tracking";

export type ExceptionCaptureClient = {
    capture(event: string, properties?: Record<string, unknown>): void;
};

export type ExceptionLevel =
    | "fatal"
    | "error"
    | "warning"
    | "log"
    | "info"
    | "debug";

export type CaptureExceptionOptions = {
    level?: ExceptionLevel;
    /** `false` for errors caught by the global handlers. */
    handled?: boolean;
};

let builder: Promise<ErrorPropertiesBuilder> | undefined;

function loadBuilder(): Promise<ErrorPropertiesBuilder> {
    builder ??= import("./exceptionBuilder")
        .then(({ createExceptionBuilder }) => createExceptionBuilder())
        .catch((error: unknown) => {
            builder = undefined;
            throw error;
        });
    return builder;
}

/**
 * Capture `$exception` on `client`, with the `$exception_list` PostHog error
 * tracking groups on. `@posthog/core` loads on the first call; a failure while
 * building is swallowed so reporting an error can never raise another one.
 */
export async function captureException(
    client: ExceptionCaptureClient,
    error: unknown,
    properties: Record<string, unknown> = {},
    { level = "error", handled = true }: CaptureExceptionOptions = {}
): Promise<void> {
    try {
        const exceptionBuilder = await loadBuilder();
        const { $exception_list } = exceptionBuilder.buildFromUnknown(error, {
            mechanism: { handled, type: "generic" },
        });
        client.capture("$exception", {
            ...properties,
            $exception_list,
            $exception_level: level,
        });
    } catch {
        // Reporting an error must never raise another one.
    }
}

export type GlobalErrorSource = "window_error" | "unhandled_rejection";

// Browser noise: the ResizeObserver warning, and cross-origin errors with nothing in them.
const IGNORED_MESSAGES = [/^ResizeObserver loop/, /^Script error\.?$/];
const DEDUPE_MS = 10_000;
const MAX_REPORTS_PER_PAGE = 20;

/** Whether `source` is one the global handlers report (an unhandled error). */
export function isGlobalErrorSource(
    source: string | undefined
): source is GlobalErrorSource {
    return source === "window_error" || source === "unhandled_rejection";
}

function messageOf(error: unknown): string {
    if (error instanceof Error) return error.message;
    return typeof error === "string" ? error : "";
}

/** Dedupe key of a rejection reason with no message: its type and top-level shape. */
function shapeOf(reason: unknown): string {
    if (reason === null || typeof reason !== "object") return String(reason);
    const name = Object.getPrototypeOf(reason)?.constructor?.name ?? "Object";
    const fields = Object.entries(reason)
        .slice(0, 8)
        .map(([key, value]) =>
            value !== null && typeof value === "object"
                ? key
                : `${key}=${String(value).slice(0, 40)}`
        );
    return `${name}{${fields.join(",")}}`;
}

/**
 * Report uncaught errors and unhandled rejections, minus browser noise,
 * repeats within 10 s and anything past 20 per page load. Returns the uninstaller.
 */
export function installGlobalErrorHandlers(
    capture: (
        error: unknown,
        source: GlobalErrorSource,
        context?: Record<string, unknown>
    ) => void
): () => void {
    if (typeof window === "undefined") return () => {};
    const lastSeen = new Map<string, number>();
    let reported = 0;
    const shouldReport = (message: string, location: string) => {
        if (reported >= MAX_REPORTS_PER_PAGE) return false;
        if (IGNORED_MESSAGES.some((pattern) => pattern.test(message))) {
            return false;
        }
        const key = `${message}|${location}`;
        const now = Date.now();
        const seen = lastSeen.get(key);
        lastSeen.set(key, now);
        if (seen !== undefined && now - seen < DEDUPE_MS) return false;
        reported++;
        return true;
    };
    const onError = (event: ErrorEvent) => {
        const message = event.message || messageOf(event.error);
        if (!shouldReport(message, `${event.filename}:${event.lineno}`)) return;
        capture(event.error ?? event, "window_error", {
            filename: event.filename,
            lineno: event.lineno,
            colno: event.colno,
        });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
        const reason = messageOf(event.reason) || shapeOf(event.reason);
        if (!shouldReport(reason, "")) return;
        capture(event.reason ?? event, "unhandled_rejection");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
    };
}
