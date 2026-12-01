import { endpointRows, finiteNumber, runPostHogEndpoint } from "./client";
import {
    campaignOverviewEndpoint,
    type PostHogEndpointVariableValues,
} from "./definitions";

/** One `(event, source, modal, device)` group; `device` is the lowercased `$device_type`. */
export type CampaignOverviewEventRow = {
    event: string;
    source: string;
    modal: string;
    device: string;
    current: number;
    previous: number;
};

export type CampaignOverviewAnalytics = {
    events: CampaignOverviewEventRow[];
    /** Distinct persons behind `sharing_link_shared` / `sharing_link_copied`. */
    ambassadors: { current: number; previous: number };
};

export type CampaignOverviewWindow = { from: Date; to: Date };

/** Which rows feed a funnel step: any of `eventNames`, narrowed by `sources` / `modals` when set. */
export type FunnelStepDefinition<Kind extends string = string> = {
    kind: Kind;
    eventNames: readonly string[];
    sources?: readonly string[];
    modals?: readonly string[];
};

export type FunnelStepResult<Kind extends string = string> = {
    kind: Kind;
    value: number;
    previousValue: number;
};

const HOUR_MS = 60 * 60 * 1000;

const EMPTY_ANALYTICS: CampaignOverviewAnalytics = {
    events: [],
    ambassadors: { current: 0, previous: 0 },
};

/** Every overview aggregate for one merchant; all zeros when PostHog is unavailable. */
export async function queryCampaignOverviewAnalytics(input: {
    merchantId: string;
    current: CampaignOverviewWindow;
    previous?: CampaignOverviewWindow;
}): Promise<CampaignOverviewAnalytics> {
    const result = await runPostHogEndpoint(
        campaignOverviewEndpoint,
        campaignOverviewVariables(input)
    );
    if (!result) return EMPTY_ANALYTICS;
    return parseCampaignOverviewRows(endpointRows(result));
}

/**
 * Hour-aligned windows so repeated dashboard views share the endpoint cache.
 * Without a comparison, the previous window is empty and starts at `current_from`.
 */
export function campaignOverviewVariables(input: {
    merchantId: string;
    current: CampaignOverviewWindow;
    previous?: CampaignOverviewWindow;
}): PostHogEndpointVariableValues<typeof campaignOverviewEndpoint> {
    const currentFrom = floorToHour(input.current.from);
    const currentTo = ceilToHour(input.current.to);
    const previousTo = input.previous
        ? Math.min(ceilToHour(input.previous.to), currentFrom)
        : currentFrom;
    const previousFrom = input.previous
        ? Math.min(floorToHour(input.previous.from), previousTo)
        : currentFrom;
    return {
        merchant_id: input.merchantId,
        current_from: toClickHouseDateTime(currentFrom),
        current_to: toClickHouseDateTime(currentTo),
        previous_from: toClickHouseDateTime(previousFrom),
        previous_to: toClickHouseDateTime(previousTo),
    };
}

export function parseCampaignOverviewRows(
    rows: Record<string, unknown>[]
): CampaignOverviewAnalytics {
    const events: CampaignOverviewEventRow[] = [];
    let ambassadors = EMPTY_ANALYTICS.ambassadors;
    for (const row of rows) {
        const current = finiteNumber(row.current_value);
        const previous = finiteNumber(row.previous_value);
        if (row.row_kind === "ambassadors") {
            ambassadors = { current, previous };
        } else if (row.row_kind === "event") {
            events.push({
                event: String(row.event ?? ""),
                source: String(row.source ?? ""),
                modal: String(row.modal ?? ""),
                device: String(row.device ?? ""),
                current,
                previous,
            });
        }
    }
    return { events, ambassadors };
}

/** Current and previous totals of the rows matching `filter`. */
export function sumMatchingRows(
    filter: Omit<FunnelStepDefinition, "kind">,
    rows: CampaignOverviewEventRow[]
): { value: number; previousValue: number } {
    let value = 0;
    let previousValue = 0;
    for (const row of rows) {
        if (!rowMatches(filter, row)) continue;
        value += row.current;
        previousValue += row.previous;
    }
    return { value, previousValue };
}

export function aggregateFunnelSteps<Kind extends string>(
    definitions: FunnelStepDefinition<Kind>[],
    rows: CampaignOverviewEventRow[]
): FunnelStepResult<Kind>[] {
    return definitions.map((step) => ({
        kind: step.kind,
        ...sumMatchingRows(step, rows),
    }));
}

/** Current-window totals of `eventNames` per `source` or `device`; zero groups are dropped. */
export function currentTotalsBy(
    rows: CampaignOverviewEventRow[],
    eventNames: readonly string[],
    key: "source" | "device"
): Map<string, number> {
    const totals = new Map<string, number>();
    for (const row of rows) {
        if (row.current === 0 || !eventNames.includes(row.event)) continue;
        totals.set(row[key], (totals.get(row[key]) ?? 0) + row.current);
    }
    return totals;
}

function rowMatches(
    filter: Omit<FunnelStepDefinition, "kind">,
    row: CampaignOverviewEventRow
): boolean {
    return (
        filter.eventNames.includes(row.event) &&
        (!filter.sources || filter.sources.includes(row.source)) &&
        (!filter.modals || filter.modals.includes(row.modal))
    );
}

function floorToHour(date: Date): number {
    return Math.floor(date.getTime() / HOUR_MS) * HOUR_MS;
}

function ceilToHour(date: Date): number {
    return Math.ceil(date.getTime() / HOUR_MS) * HOUR_MS;
}

function toClickHouseDateTime(epochMs: number): string {
    return new Date(epochMs).toISOString().slice(0, 19).replace("T", " ");
}
