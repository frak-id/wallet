import { describe, expect, it } from "vitest";
import {
    type CampaignOverviewEventRow,
    campaignOverviewEndpoint,
} from "../../infrastructure/integrations/posthog/endpoints";
import {
    SHARE_EVENT_NAMES,
    sharingDeviceBuckets,
    sharingPlatformBuckets,
    walletFunnelDefinition,
    websiteFunnelDefinition,
} from "./funnelDefinitions";

function shareRow(
    overrides: Partial<CampaignOverviewEventRow>
): CampaignOverviewEventRow {
    return {
        event: "sharing_link_shared",
        source: "",
        modal: "",
        device: "",
        current: 0,
        previous: 0,
        ...overrides,
    };
}

describe("funnel definitions", () => {
    it("only name events the campaign_overview_analytics SQL selects", () => {
        const eventNames = [
            ...websiteFunnelDefinition(),
            ...walletFunnelDefinition(),
        ].flatMap((step) => step.eventNames);

        for (const event of [...eventNames, ...SHARE_EVENT_NAMES]) {
            expect(campaignOverviewEndpoint.query).toContain(`'${event}'`);
        }
    });
});

describe("sharingPlatformBuckets", () => {
    it("splits current shares into merchant site and wallet app, dropping other sources", () => {
        expect(
            sharingPlatformBuckets([
                shareRow({ source: "sharing_page_listener", current: 2 }),
                shareRow({
                    event: "sharing_link_copied",
                    source: "modal",
                    current: 1,
                }),
                shareRow({ source: "explorer_detail", current: 5 }),
                shareRow({ source: "referral_code", current: 9 }),
                shareRow({
                    event: "sharing_link_started",
                    source: "modal",
                    current: 7,
                }),
            ])
        ).toEqual([
            { kind: "merchant_site", value: 3 },
            { kind: "wallet_app", value: 5 },
        ]);
    });

    it("reports both platforms at zero without data", () => {
        expect(sharingPlatformBuckets([])).toEqual([
            { kind: "merchant_site", value: 0 },
            { kind: "wallet_app", value: 0 },
        ]);
    });
});

describe("sharingDeviceBuckets", () => {
    it("maps $device_type to device kinds, sorted by value, unknown as other", () => {
        expect(
            sharingDeviceBuckets([
                shareRow({ device: "desktop", current: 2 }),
                shareRow({ device: "mobile", current: 5 }),
                shareRow({ device: "", current: 1 }),
                shareRow({ device: "console", current: 1 }),
            ])
        ).toEqual([
            { kind: "mobile", value: 5 },
            { kind: "desktop", value: 2 },
            { kind: "other", value: 2 },
        ]);
    });

    it("omits device kinds that only have previous-window shares", () => {
        expect(
            sharingDeviceBuckets([
                shareRow({ device: "tablet", current: 0, previous: 4 }),
            ])
        ).toEqual([]);
    });
});
