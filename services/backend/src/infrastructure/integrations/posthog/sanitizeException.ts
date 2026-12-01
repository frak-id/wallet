import { DrizzleQueryError } from "drizzle-orm";
import { BaseError } from "viem";

// eRPC and provider URLs carry their credential as a query parameter.
const SECRET_QUERY_PARAM =
    /([?&](?:[a-z\d-]*[_-])?(?:token|apikey|api_key|key|secret)=)[^&\s"']+/gi;
const DRIZZLE_PARAMS_SEPARATOR = "\nparams:";
const MAX_CAUSE_DEPTH = 5;

export function redactSecrets(text: string): string {
    return text.replace(SECRET_QUERY_PARAM, "$1[redacted]");
}

/** Keeps only the `at …` frames: the header line repeats the unsanitised message. */
function stackFrames(stack: string | undefined): string {
    return (stack ?? "")
        .split("\n")
        .filter((line) => /^\s+at /.test(line))
        .join("\n");
}

function rebuild(
    source: Error,
    name: string,
    message: string,
    depth: number
): Error {
    const clean = new Error(redactSecrets(message));
    clean.name = name;
    clean.stack = redactSecrets(
        `${name}: ${clean.message}\n${stackFrames(source.stack)}`
    );
    if (source.cause !== undefined && depth < MAX_CAUSE_DEPTH) {
        clean.cause = sanitizeException(source.cause, depth + 1);
    }
    return clean;
}

/**
 * Copy of `error` safe to send to PostHog: drizzle query params (emails,
 * wallets, proofs) and viem request details (RPC URLs, bodies) are dropped,
 * and credential query parameters are redacted along the whole cause chain.
 */
export function sanitizeException(error: unknown, depth = 0): unknown {
    if (typeof error === "string") return redactSecrets(error);
    if (!(error instanceof Error)) return error;
    if (error instanceof DrizzleQueryError) {
        if (error.cause !== undefined && depth < MAX_CAUSE_DEPTH) {
            return sanitizeException(error.cause, depth + 1);
        }
        const cut = error.message.indexOf(DRIZZLE_PARAMS_SEPARATOR);
        const message =
            cut === -1 ? error.message : error.message.slice(0, cut);
        return rebuild(error, error.name, message, MAX_CAUSE_DEPTH);
    }
    if (error instanceof BaseError) {
        return rebuild(error, error.name, error.shortMessage, depth);
    }
    return rebuild(error, error.name, error.message, depth);
}
