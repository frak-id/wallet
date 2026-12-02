/** PostHog SQL variable types (`InsightVariable.type`). */
export type PostHogVariableType =
    | "String"
    | "Number"
    | "Boolean"
    | "List"
    | "Date";

/** The only cache/materialization periods PostHog accepts, in seconds. */
export type PostHogDataFreshness =
    | 900
    | 1800
    | 3600
    | 21600
    | 43200
    | 86400
    | 604800;

/** A project-level SQL variable, referenced in HogQL as `{variables.<codeName>}`. */
export type PostHogEndpointVariable<CodeName extends string = string> = {
    // PostHog derives `code_name` from `name`, so the variable is created with `name = codeName`.
    codeName: CodeName;
    type: PostHogVariableType;
    defaultValue: string | number | boolean;
};

/** A HogQL endpoint as created in PostHog by `scripts/syncPostHogEndpoints.ts`. */
export type PostHogEndpointDefinition<CodeName extends string = string> = {
    name: string;
    description: string;
    query: string;
    variables: readonly PostHogEndpointVariable<CodeName>[];
    dataFreshnessSeconds: PostHogDataFreshness;
    isMaterialized: boolean;
};

export type PostHogEndpointVariableValues<
    Definition extends PostHogEndpointDefinition,
> = Record<Definition["variables"][number]["codeName"], string | number>;

/** The events the campaign overview reads: the funnels may only name these, and the history import copies them. */
export const CAMPAIGN_OVERVIEW_EVENTS = [
    "sharing_page_viewed",
    "sharing_link_started",
    "sharing_link_copied",
    "sharing_link_shared",
    "explorer_card_viewed",
    "wallet_modal_opened",
] as const;

/**
 * Every event the campaign overview reads, one call per merchant and window pair.
 * Windows are half-open `[from, to)` UTC `YYYY-MM-DD HH:MM:SS` strings, and the
 * previous window must end at or before `current_from` (it bounds the scan).
 */
export const campaignOverviewEndpoint = {
    name: "campaign_overview_analytics",
    description:
        "Merchant campaign overview: per (event, source, modal, device) counts of the sharing/explorer events in the current and previous windows, plus one `ambassadors` row (first, so the LIMIT never drops it) with the distinct wallets (persons when anonymous) who shared or copied a link. Read by the backend CampaignOverviewOrchestrator.",
    query: `SELECT row_kind, event, source, modal, device, current_value, previous_value
FROM (
    SELECT
        'event' AS row_kind,
        event,
        ifNull(properties.source, '') AS source,
        ifNull(properties.modal, '') AS modal,
        lower(ifNull(properties.$device_type, '')) AS device,
        countIf(timestamp >= toDateTime({variables.current_from}, 'UTC') AND timestamp < toDateTime({variables.current_to}, 'UTC')) AS current_value,
        countIf(timestamp >= toDateTime({variables.previous_from}, 'UTC') AND timestamp < toDateTime({variables.previous_to}, 'UTC')) AS previous_value
    FROM events
    WHERE properties.merchant_id = {variables.merchant_id}
        AND event IN (${CAMPAIGN_OVERVIEW_EVENTS.map((event) => `'${event}'`).join(", ")})
        AND timestamp >= toDateTime({variables.previous_from}, 'UTC')
        AND timestamp < toDateTime({variables.current_to}, 'UTC')
    GROUP BY event, source, modal, device
    UNION ALL
    SELECT
        'ambassadors' AS row_kind,
        '' AS event,
        '' AS source,
        '' AS modal,
        '' AS device,
        uniqIf(if(notEmpty(ifNull(events.properties.wallet, '')), lower(events.properties.wallet), toString(person_id)), timestamp >= toDateTime({variables.current_from}, 'UTC') AND timestamp < toDateTime({variables.current_to}, 'UTC')) AS current_value,
        uniqIf(if(notEmpty(ifNull(events.properties.wallet, '')), lower(events.properties.wallet), toString(person_id)), timestamp >= toDateTime({variables.previous_from}, 'UTC') AND timestamp < toDateTime({variables.previous_to}, 'UTC')) AS previous_value
    FROM events
    WHERE events.properties.merchant_id = {variables.merchant_id}
        AND events.event IN ('sharing_link_shared', 'sharing_link_copied')
        AND events.timestamp >= toDateTime({variables.previous_from}, 'UTC')
        AND events.timestamp < toDateTime({variables.current_to}, 'UTC')
)
ORDER BY row_kind, current_value DESC
LIMIT 10000`,
    variables: [
        { codeName: "merchant_id", type: "String", defaultValue: "" },
        {
            codeName: "current_from",
            type: "String",
            defaultValue: "2026-11-01 00:00:00",
        },
        {
            codeName: "current_to",
            type: "String",
            defaultValue: "2026-12-01 00:00:00",
        },
        {
            codeName: "previous_from",
            type: "String",
            defaultValue: "2026-10-01 00:00:00",
        },
        {
            codeName: "previous_to",
            type: "String",
            defaultValue: "2026-11-01 00:00:00",
        },
    ],
    dataFreshnessSeconds: 900,
    isMaterialized: false,
} as const satisfies PostHogEndpointDefinition;

/** All-time `explorer_card_viewed` count per merchant: no variables, so it is materialized. */
export const explorerCardViewsEndpoint = {
    name: "explorer_card_views",
    description:
        "All-time count of `explorer_card_viewed` events per `merchant_id`. Read by the backend ExplorerOrchestrator (merchant popularity in the wallet explorer).",
    query: `SELECT properties.merchant_id AS merchant_id, count() AS views
FROM events
WHERE event = 'explorer_card_viewed'
    AND notEmpty(ifNull(properties.merchant_id, ''))
GROUP BY merchant_id
ORDER BY views DESC
LIMIT 10000`,
    variables: [],
    dataFreshnessSeconds: 21600,
    isMaterialized: true,
} as const satisfies PostHogEndpointDefinition;

export const postHogEndpointDefinitions: readonly PostHogEndpointDefinition[] =
    [campaignOverviewEndpoint, explorerCardViewsEndpoint];
