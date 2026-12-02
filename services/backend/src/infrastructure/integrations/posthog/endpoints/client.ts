import { log } from "@backend-infrastructure/external/logger";
import ky from "ky";
import { infraMetrics } from "../../../telemetry/infraMetrics";
import type {
    PostHogEndpointDefinition,
    PostHogEndpointVariableValues,
} from "./definitions";

/** `POST …/endpoints/{name}/run` body subset we read: rows are positional, named by `columns`. */
export type PostHogEndpointRunResult = {
    columns: string[];
    results: unknown[][];
};

type PostHogEndpointConfig = {
    apiHost: string;
    projectId: string;
    personalApiKey: string;
};

// Two attempts plus one Retry-After wait (capped at the timeout) stay below Bun's 30 s idleTimeout.
const DEFAULT_ATTEMPT_TIMEOUT_MS = 8_000;

let missingConfigLogged = false;

function readConfig(): PostHogEndpointConfig | undefined {
    const apiHost = process.env.POSTHOG_API_HOST;
    const projectId = process.env.POSTHOG_PROJECT_ID;
    const personalApiKey = process.env.POSTHOG_PERSONAL_API_KEY;
    if (!apiHost || !projectId || !personalApiKey) return undefined;
    return {
        apiHost: apiHost.replace(/\/+$/, ""),
        projectId,
        personalApiKey,
    };
}

/**
 * Runs an endpoint from `definitions.ts`. Never throws: missing config, HTTP
 * errors (after one retry on 429/503) and malformed bodies all return `null`,
 * so callers degrade to empty analytics instead of failing the request.
 */
export async function runPostHogEndpoint<
    Definition extends PostHogEndpointDefinition,
>(
    definition: Definition,
    variables: PostHogEndpointVariableValues<Definition>,
    options: { attemptTimeoutMs?: number } = {}
): Promise<PostHogEndpointRunResult | null> {
    const config = readConfig();
    if (!config) {
        infraMetrics.posthogEndpointFailure(definition.name, "config");
        if (!missingConfigLogged) {
            missingConfigLogged = true;
            log.warn(
                "PostHog endpoints disabled: POSTHOG_API_HOST, POSTHOG_PROJECT_ID or POSTHOG_PERSONAL_API_KEY missing"
            );
        }
        return null;
    }

    const attemptTimeoutMs =
        options.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
    try {
        const body = await ky
            .post(
                `${config.apiHost}/api/environments/${config.projectId}/endpoints/${definition.name}/run`,
                {
                    headers: {
                        Authorization: `Bearer ${config.personalApiKey}`,
                    },
                    json: { variables },
                    timeout: attemptTimeoutMs,
                    retry: {
                        limit: 1,
                        methods: ["post"],
                        statusCodes: [429, 503],
                        backoffLimit: 5_000,
                        // ky waits a server's Retry-After uncapped by default.
                        maxRetryAfter: attemptTimeoutMs,
                    },
                }
            )
            .json<Partial<PostHogEndpointRunResult>>();
        if (!Array.isArray(body.columns) || !Array.isArray(body.results)) {
            infraMetrics.posthogEndpointFailure(definition.name, "shape");
            log.error(
                { endpoint: definition.name },
                "PostHog endpoint returned no columns/results"
            );
            return null;
        }
        return { columns: body.columns, results: body.results };
    } catch (error) {
        infraMetrics.posthogEndpointFailure(
            definition.name,
            error instanceof SyntaxError ? "shape" : "http"
        );
        log.error(
            { err: error, endpoint: definition.name },
            "PostHog endpoint run failed"
        );
        return null;
    }
}

/** Zips positional rows with their column names. */
export function endpointRows(
    result: PostHogEndpointRunResult | null
): Record<string, unknown>[] {
    if (!result) return [];
    return result.results
        .filter((row) => Array.isArray(row))
        .map((row) =>
            Object.fromEntries(
                result.columns.map((column, index) => [column, row[index]])
            )
        );
}

/** Coerces a ClickHouse number (UInt64 may arrive as a string) to a finite number, else 0. */
export function finiteNumber(value: unknown): number {
    const parsed = typeof value === "string" ? Number(value) : value;
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}
