import { log } from "@backend-infrastructure/external/logger";
import { Elysia } from "elysia";
// Leaf import: the `@backend-utils` barrel imports back into `infrastructure/`.
import { isUuid } from "../../../utils/uuid";
import { errorStatus } from "../../telemetry/errorStatus";
import { getPostHog } from "./client";
import { sanitizeException } from "./sanitizeException";

const SESSION_HEADER = "x-posthog-session-id";
// The merchant webhook group answers its errors as `200 ko: …` (plugin contract).
const KO_WEBHOOK_ROUTE_PREFIX = "/ext/merchant/:merchantId/webhook/";
const CAPTURE_WINDOW_MS = 60_000;
const MAX_CAPTURES_PER_WINDOW = 10;

let windowStartedAt = 0;
const capturesInWindow = new Map<string, number>();

/** Fixed one-minute window per `route|error name`; the map is cleared each window so it stays bounded. */
function claimCaptureSlot(key: string, now: number): boolean {
    if (now - windowStartedAt >= CAPTURE_WINDOW_MS) {
        windowStartedAt = now;
        capturesInWindow.clear();
    }
    const count = capturesInWindow.get(key) ?? 0;
    if (count >= MAX_CAPTURES_PER_WINDOW) return false;
    capturesInWindow.set(key, count + 1);
    return true;
}

/** `identityGroupId` is set by `identityContext` on the routes that mount it. */
function identityGroupIdOf(ctx: object): string | undefined {
    if (!("identityGroupId" in ctx)) return undefined;
    return typeof ctx.identityGroupId === "string" && ctx.identityGroupId
        ? ctx.identityGroupId
        : undefined;
}

/** Sends 5xx to PostHog error tracking, sanitised and rate limited; 4xx and validation errors are skipped. */
export const postHogErrorCapture = new Elysia({
    name: "telemetry.posthog-errors",
}).onError({ as: "global" }, (ctx) => {
    const { request, route, set, code, error } = ctx;
    const status = errorStatus(code, error, set);
    if (status < 500) return;
    const posthog = getPostHog();
    if (!posthog) return;
    try {
        const exception = sanitizeException(error);
        const matchedRoute = route ?? "unmatched";
        const errorName =
            exception instanceof Error ? exception.name : typeof exception;
        if (!claimCaptureSlot(`${matchedRoute}|${errorName}`, Date.now())) {
            return;
        }
        const sessionId = request.headers.get(SESSION_HEADER);
        posthog.captureException(exception, {
            distinctId: identityGroupIdOf(ctx),
            properties: {
                ...(sessionId &&
                    isUuid(sessionId) && { $session_id: sessionId }),
                route: matchedRoute,
                method: request.method,
                status_code: status,
                ...(matchedRoute.startsWith(KO_WEBHOOK_ROUTE_PREFIX) && {
                    responded_status: 200,
                }),
                source_surface: "backend",
            },
        });
    } catch (err) {
        log.warn({ err }, "PostHog exception capture failed");
    }
});
