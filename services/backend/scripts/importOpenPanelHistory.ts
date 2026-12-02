import { parseArgs } from "node:util";
import {
    POSTHOG_API_HOST,
    POSTHOG_INGEST_HOST,
} from "../../../packages/dev-tooling/src/posthog";
import { CAMPAIGN_OVERVIEW_EVENTS } from "../src/infrastructure/integrations/posthog/endpoints/definitions";

const USAGE = `Usage: bun scripts/importOpenPanelHistory.ts [--apply]
Copies the OpenPanel history of the events the backend reads into PostHog, skipping
events PostHog already has (same event + distinct id within 10 s). Dry-run unless --apply.
Env: OPENPANEL_API_URL, OPENPANEL_CLIENT_ID, OPENPANEL_CLIENT_SECRET, [OPENPANEL_PROJECT_ID=wallet],
     POSTHOG_PROJECT_ID, POSTHOG_PERSONAL_API_KEY (query:read, project:read), [POSTHOG_API_HOST=${POSTHOG_API_HOST}],
     with --apply: POSTHOG_TOKEN (must be POSTHOG_PROJECT_ID's token), [POSTHOG_HOST=${POSTHOG_INGEST_HOST}].`;

export const IMPORTED_EVENTS = CAMPAIGN_OVERVIEW_EVENTS;

const KEPT_PROPERTIES = [
    "merchant_id",
    "source",
    "modal",
    "surface",
    "platform",
    "app_version",
    "sdk_version",
    "wallet",
    "entry_point",
    "handed_off",
    "from_stack",
    "isIframe",
    "isPwa",
    "isTauri",
    "native",
];

const DEVICE_TYPES: Record<string, string> = {
    mobile: "Mobile",
    desktop: "Desktop",
    tablet: "Tablet",
};

const DEDUPE_WINDOW_MS = 10_000;
const OPENPANEL_PAGE_SIZE = 1000;
// HogQL caps a result at 50k rows: far above the ~10k history plus the mirror.
const POSTHOG_QUERY_LIMIT = 50_000;
const POSTHOG_BATCH_SIZE = 500;

/** `GET /export/events` row with `includes=properties,device,origin`. */
export type OpenPanelEvent = {
    id: string;
    name: string;
    deviceId: string;
    profileId?: string | null;
    createdAt: string;
    properties?: Record<string, unknown>;
    os?: string;
    browser?: string;
    device?: string;
    path?: string;
    origin?: string;
};

export type PostHogBatchEvent = {
    event: string;
    distinct_id: string;
    uuid: string;
    timestamp: string;
    properties: Record<string, unknown>;
};

type OpenPanelConfig = {
    apiUrl: string;
    clientId: string;
    clientSecret: string;
    projectId: string;
};

type PostHogQueryConfig = {
    apiHost: string;
    projectId: string;
    personalApiKey: string;
};

export async function fetchOpenPanelEvents(
    config: OpenPanelConfig,
    event: string
): Promise<OpenPanelEvent[]> {
    const events: OpenPanelEvent[] = [];
    for (let page = 1; ; page++) {
        const params = new URLSearchParams({
            projectId: config.projectId,
            event,
            start: "2024-01-01",
            end: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
            page: String(page),
            limit: String(OPENPANEL_PAGE_SIZE),
            includes: "properties,device,origin",
        });
        const response = await fetch(
            `${config.apiUrl.replace(/\/+$/, "")}/export/events?${params}`,
            {
                headers: {
                    "openpanel-client-id": config.clientId,
                    "openpanel-client-secret": config.clientSecret,
                },
            }
        );
        if (!response.ok) {
            throw new Error(
                `OpenPanel ${event} page ${page} → ${response.status}`
            );
        }
        const body = (await response.json()) as {
            meta: { pages: number };
            data: OpenPanelEvent[];
        };
        events.push(...body.data);
        if (page >= body.meta.pages || body.data.length === 0) return events;
    }
}

/** Dedupe reads POSTHOG_PROJECT_ID while writes go to POSTHOG_TOKEN's project: refuse when they differ. */
export async function assertProjectToken(
    config: PostHogQueryConfig,
    token: string
): Promise<void> {
    const response = await fetch(
        `${config.apiHost.replace(/\/+$/, "")}/api/projects/${config.projectId}/`,
        { headers: { Authorization: `Bearer ${config.personalApiKey}` } }
    );
    if (!response.ok) {
        throw new Error(
            `PostHog project ${config.projectId} → ${response.status}: ${await response.text()}`
        );
    }
    const { api_token } = (await response.json()) as { api_token?: string };
    if (api_token !== token) {
        throw new Error(
            `POSTHOG_TOKEN is not the token of project ${config.projectId}: dedupe and writes would target different projects`
        );
    }
}

/** `event|distinct_id` (lowercased) → epoch ms of the events PostHog already has. */
export async function fetchPostHogTimestamps(
    config: PostHogQueryConfig,
    since: Date
): Promise<Map<string, number[]>> {
    const response = await fetch(
        `${config.apiHost.replace(/\/+$/, "")}/api/projects/${config.projectId}/query/`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${config.personalApiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                // The default serves a cached result for up to an hour: a re-run would miss what the last one sent.
                refresh: "force_blocking",
                query: {
                    kind: "HogQLQuery",
                    query: `SELECT event, distinct_id, toUnixTimestamp(timestamp)
FROM events
WHERE event IN (${IMPORTED_EVENTS.map((name) => `'${name}'`).join(", ")}) AND timestamp >= toDateTime({since}, 'UTC')
LIMIT 50000`,
                    values: {
                        since: since
                            .toISOString()
                            .slice(0, 19)
                            .replace("T", " "),
                    },
                },
            }),
        }
    );
    if (!response.ok) {
        throw new Error(
            `PostHog query → ${response.status}: ${await response.text()}`
        );
    }
    const { results } = (await response.json()) as {
        results: [string, string, number][];
    };
    if (results.length >= POSTHOG_QUERY_LIMIT) {
        throw new Error(
            "PostHog returned the row cap: dedupe would be partial"
        );
    }
    const seen = new Map<string, number[]>();
    for (const [event, distinctId, unixSeconds] of results) {
        const key = dedupeKey(event, distinctId);
        const timestamps = seen.get(key) ?? [];
        timestamps.push(unixSeconds * 1000);
        seen.set(key, timestamps);
    }
    return seen;
}

function dedupeKey(event: string, distinctId: string): string {
    return `${event}|${distinctId.toLowerCase()}`;
}

/**
 * Consumes the closest PostHog timestamp, so one PostHog event dedupes one OpenPanel event.
 * The id this import sends under goes first: a burst on one device must not take another event's copy.
 */
export function isAlreadyInPostHog(
    event: OpenPanelEvent,
    seen: Map<string, number[]>
): boolean {
    const at = Date.parse(event.createdAt);
    const ids = [event.profileId || event.deviceId, event.deviceId];
    for (const distinctId of new Set(ids)) {
        if (!distinctId) continue;
        const timestamps = seen.get(dedupeKey(event.name, distinctId)) ?? [];
        const match = closestWithinWindow(timestamps, at);
        if (match === -1) continue;
        timestamps.splice(match, 1);
        return true;
    }
    return false;
}

function closestWithinWindow(timestamps: number[], at: number): number {
    let best = -1;
    for (const [index, t] of timestamps.entries()) {
        const distance = Math.abs(t - at);
        if (distance > DEDUPE_WINDOW_MS) continue;
        if (best === -1 || distance < Math.abs((timestamps[best] ?? 0) - at)) {
            best = index;
        }
    }
    return best;
}

export function toPostHogEvent(event: OpenPanelEvent): PostHogBatchEvent {
    const properties: Record<string, unknown> = {
        imported_from: "openpanel",
        $process_person_profile: false,
        // The batch is sent from the operator's machine: never geolocate its IP.
        $geoip_disable: true,
    };
    for (const key of KEPT_PROPERTIES) {
        const value = event.properties?.[key];
        if (value !== undefined && value !== null && value !== "") {
            properties[key] = value;
        }
    }
    const deviceType = DEVICE_TYPES[event.device ?? ""];
    if (deviceType) properties.$device_type = deviceType;
    if (event.os) properties.$os = event.os;
    if (event.browser) properties.$browser = event.browser;
    if (event.path) properties.$pathname = event.path;
    if (event.origin && event.path) {
        properties.$current_url = `${event.origin}${event.path}`;
    }
    return {
        event: event.name,
        // OpenPanel's profile (wallet once known, else the device) is what its `uniq(profile_id)` counted.
        distinct_id: event.profileId || event.deviceId,
        uuid: event.id,
        timestamp: event.createdAt,
        properties,
    };
}

async function sendBatch(
    host: string,
    token: string,
    batch: PostHogBatchEvent[]
): Promise<void> {
    const response = await fetch(`${host.replace(/\/+$/, "")}/batch/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            api_key: token,
            historical_migration: true,
            batch,
        }),
    });
    if (!response.ok) {
        throw new Error(
            `PostHog /batch/ → ${response.status}: ${await response.text()}`
        );
    }
}

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        console.error(`Missing ${name}\n\n${USAGE}`);
        process.exit(1);
    }
    return value;
}

async function main(): Promise<void> {
    const { values } = parseArgs({
        args: process.argv.slice(2),
        options: { apply: { type: "boolean", default: false } },
    });
    const openPanel: OpenPanelConfig = {
        apiUrl: requireEnv("OPENPANEL_API_URL"),
        clientId: requireEnv("OPENPANEL_CLIENT_ID"),
        clientSecret: requireEnv("OPENPANEL_CLIENT_SECRET"),
        projectId: process.env.OPENPANEL_PROJECT_ID || "wallet",
    };
    const postHog: PostHogQueryConfig = {
        apiHost: process.env.POSTHOG_API_HOST || POSTHOG_API_HOST,
        projectId: requireEnv("POSTHOG_PROJECT_ID"),
        personalApiKey: requireEnv("POSTHOG_PERSONAL_API_KEY"),
    };
    const capture = values.apply
        ? {
              host: process.env.POSTHOG_HOST || POSTHOG_INGEST_HOST,
              token: requireEnv("POSTHOG_TOKEN"),
          }
        : undefined;
    if (capture) await assertProjectToken(postHog, capture.token);

    const history: OpenPanelEvent[] = [];
    for (const event of IMPORTED_EVENTS) {
        const events = await fetchOpenPanelEvents(openPanel, event);
        console.log(`openpanel ${event}: ${events.length}`);
        history.push(...events);
    }
    if (history.length === 0) return;

    const earliest = Math.min(...history.map((e) => Date.parse(e.createdAt)));
    const seen = await fetchPostHogTimestamps(
        postHog,
        new Date(earliest - DEDUPE_WINDOW_MS)
    );
    const toImport = history.filter((e) => !isAlreadyInPostHog(e, seen));
    for (const event of IMPORTED_EVENTS) {
        const total = history.filter((e) => e.name === event).length;
        const kept = toImport.filter((e) => e.name === event).length;
        console.log(
            `${event}: ${kept} to import, ${total - kept} already in PostHog`
        );
    }

    const batch = toImport.map(toPostHogEvent);
    if (!capture) {
        console.log("Dry run, sample:", JSON.stringify(batch[0], null, 2));
        console.log("Pass --apply to send.");
        return;
    }
    for (let i = 0; i < batch.length; i += POSTHOG_BATCH_SIZE) {
        await sendBatch(
            capture.host,
            capture.token,
            batch.slice(i, i + POSTHOG_BATCH_SIZE)
        );
        console.log(
            `sent ${Math.min(i + POSTHOG_BATCH_SIZE, batch.length)}/${batch.length}`
        );
    }
}

if (import.meta.main) {
    await main();
}
