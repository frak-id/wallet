import {
    type CampaignOverviewEventRow,
    currentTotalsBy,
    type FunnelStepDefinition,
} from "../../infrastructure/integrations/posthog/endpoints";
import type {
    OverviewFunnelKind,
    OverviewSharingDeviceBucket,
    OverviewSharingDeviceKind,
    OverviewSharingPlatformBucket,
} from "../schemas/campaignOverviewSchemas";

/**
 * Campaign-product funnel + sharing definitions for the overview
 * dashboard: which events, `properties.source` and `properties.modal`
 * values feed each step, and how share rows split by platform/device.
 * Every event named here must be in the `campaign_overview_analytics` SQL.
 */

/**
 * Sources from which a share was initiated inside the Frak wallet
 * app. Used by the wallet-funnel and by the merchant-vs-wallet
 * sharing split.
 */
export const WALLET_SHARING_SOURCES = [
    "sharing_page_wallet",
    "explorer_detail",
    "welcome_card",
];

/**
 * Sources from which a share was initiated on the merchant's own
 * site (SDK listener iframe, modal).
 */
export const WEBSITE_SHARING_SOURCES = ["sharing_page_listener", "modal"];

/** Events counted as a share: the accurate KPIs and the sharing breakdowns. */
export const SHARE_EVENT_NAMES = ["sharing_link_shared", "sharing_link_copied"];

/**
 * PostHog's lowercased `$device_type` (`Mobile | Desktop | Tablet`).
 * Anything else maps to `"other"` so the FE never receives an unbounded label.
 */
export const DEVICE_KIND_MAP: Record<string, OverviewSharingDeviceKind> = {
    mobile: "mobile",
    desktop: "desktop",
    tablet: "tablet",
};

/**
 * Website-side share funnel — share CTAs shown on the merchant's own
 * pages, leading to a `sharing_link_shared` or `sharing_link_copied`
 * event.
 */
export function websiteFunnelDefinition(): FunnelStepDefinition<OverviewFunnelKind>[] {
    return [
        { kind: "share_cta_seen", eventNames: ["sharing_page_viewed"] },
        {
            kind: "share_initiated",
            eventNames: ["sharing_link_started", "sharing_link_copied"],
            sources: WEBSITE_SHARING_SOURCES,
        },
        {
            kind: "link_shared",
            eventNames: ["sharing_link_shared", "sharing_link_copied"],
            sources: WEBSITE_SHARING_SOURCES,
        },
    ];
}

/**
 * Wallet-app share funnel — share CTAs shown inside the Frak wallet
 * (explorer detail, welcome card, sharing page). Has two extra steps
 * before the share itself because wallet shares come from explorer
 * impressions, not banner impressions.
 */
export function walletFunnelDefinition(): FunnelStepDefinition<OverviewFunnelKind>[] {
    return [
        { kind: "explorer_impressions", eventNames: ["explorer_card_viewed"] },
        {
            kind: "brand_page_opened",
            eventNames: ["wallet_modal_opened"],
            modals: ["explorerDetail"],
        },
        {
            kind: "share_initiated",
            eventNames: ["sharing_link_started", "sharing_link_copied"],
            sources: WALLET_SHARING_SOURCES,
        },
        {
            kind: "link_shared",
            eventNames: ["sharing_link_shared", "sharing_link_copied"],
            sources: WALLET_SHARING_SOURCES,
        },
    ];
}

/** Current-window shares split by where they started; unknown sources are dropped. */
export function sharingPlatformBuckets(
    events: CampaignOverviewEventRow[]
): OverviewSharingPlatformBucket[] {
    let walletApp = 0;
    let merchantSite = 0;
    for (const [source, value] of currentTotalsBy(
        events,
        SHARE_EVENT_NAMES,
        "source"
    )) {
        if (WALLET_SHARING_SOURCES.includes(source)) {
            walletApp += value;
        } else if (WEBSITE_SHARING_SOURCES.includes(source)) {
            merchantSite += value;
        }
    }
    return [
        { kind: "merchant_site", value: merchantSite },
        { kind: "wallet_app", value: walletApp },
    ];
}

/** Current-window shares per device class, largest first; empty classes are omitted. */
export function sharingDeviceBuckets(
    events: CampaignOverviewEventRow[]
): OverviewSharingDeviceBucket[] {
    const byKind = new Map<OverviewSharingDeviceBucket["kind"], number>();
    for (const [device, value] of currentTotalsBy(
        events,
        SHARE_EVENT_NAMES,
        "device"
    )) {
        const kind = DEVICE_KIND_MAP[device] ?? "other";
        byKind.set(kind, (byKind.get(kind) ?? 0) + value);
    }
    return Array.from(byKind, ([kind, value]) => ({ kind, value })).sort(
        (a, b) => b.value - a.value
    );
}
