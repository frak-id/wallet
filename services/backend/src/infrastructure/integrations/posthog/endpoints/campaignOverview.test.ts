import { describe, expect, it } from "vitest";
import {
    aggregateFunnelSteps,
    type CampaignOverviewEventRow,
    campaignOverviewVariables,
    currentTotalsBy,
    type FunnelStepDefinition,
    parseCampaignOverviewRows,
    sumMatchingRows,
} from "./campaignOverview";
import { endpointRows } from "./client";

function row(
    event: string,
    current: number,
    previous = 0,
    overrides: Partial<CampaignOverviewEventRow> = {}
): CampaignOverviewEventRow {
    return {
        event,
        source: "",
        modal: "",
        device: "",
        current,
        previous,
        ...overrides,
    };
}

describe("campaignOverviewVariables", () => {
    it("floors `from` and ceils `to` to the hour, in ClickHouse UTC format", () => {
        const variables = campaignOverviewVariables({
            merchantId: "m1",
            current: {
                from: new Date("2026-11-01T00:00:00.000Z"),
                to: new Date("2026-11-30T23:59:59.999Z"),
            },
            previous: {
                from: new Date("2026-10-02T00:00:00.000Z"),
                to: new Date("2026-10-31T23:59:59.999Z"),
            },
        });

        expect(variables).toEqual({
            merchant_id: "m1",
            current_from: "2026-11-01 00:00:00",
            current_to: "2026-12-01 00:00:00",
            previous_from: "2026-10-02 00:00:00",
            previous_to: "2026-11-01 00:00:00",
        });
    });

    it("rounds an open `to` (now) up to the next hour", () => {
        const variables = campaignOverviewVariables({
            merchantId: "m1",
            current: {
                from: new Date("2026-11-01T00:00:00.000Z"),
                to: new Date("2026-12-01T10:17:42.123Z"),
            },
        });

        expect(variables.current_to).toBe("2026-12-01 11:00:00");
    });

    it("collapses the previous window onto current_from without a comparison", () => {
        const variables = campaignOverviewVariables({
            merchantId: "m1",
            current: {
                from: new Date(0),
                to: new Date("2026-12-01T10:00:00.000Z"),
            },
        });

        expect(variables.current_from).toBe("1970-01-01 00:00:00");
        expect(variables.previous_from).toBe("1970-01-01 00:00:00");
        expect(variables.previous_to).toBe("1970-01-01 00:00:00");
    });

    it("never lets the previous window end after current_from", () => {
        const variables = campaignOverviewVariables({
            merchantId: "m1",
            current: {
                from: new Date("2026-11-01T00:00:00.000Z"),
                to: new Date("2026-11-02T00:00:00.000Z"),
            },
            previous: {
                from: new Date("2026-10-31T00:00:00.000Z"),
                to: new Date("2026-11-01T00:30:00.000Z"),
            },
        });

        expect(variables.previous_to).toBe("2026-11-01 00:00:00");
    });
});

describe("parseCampaignOverviewRows", () => {
    it("splits event rows from the ambassadors row", () => {
        const rows = endpointRows({
            columns: [
                "row_kind",
                "event",
                "source",
                "modal",
                "device",
                "current_value",
                "previous_value",
            ],
            results: [
                ["event", "sharing_link_shared", "modal", "", "mobile", 4, 1],
                ["ambassadors", "", "", "", "", 3, 2],
            ],
        });

        expect(parseCampaignOverviewRows(rows)).toEqual({
            events: [
                row("sharing_link_shared", 4, 1, {
                    source: "modal",
                    device: "mobile",
                }),
            ],
            ambassadors: { current: 3, previous: 2 },
        });
    });

    it("coerces string and non-finite counts (NaN would 422 the endpoint)", () => {
        const parsed = parseCampaignOverviewRows([
            {
                row_kind: "event",
                event: "e1",
                current_value: "12",
                previous_value: Number.NaN,
            },
        ]);

        expect(parsed.events[0]).toEqual(row("e1", 12, 0));
    });

    it("returns zero ambassadors when the row is missing", () => {
        expect(parseCampaignOverviewRows([])).toEqual({
            events: [],
            ambassadors: { current: 0, previous: 0 },
        });
    });
});

describe("aggregateFunnelSteps", () => {
    it("sums every event name of a step, current and previous", () => {
        const definitions: FunnelStepDefinition[] = [
            { kind: "combined", eventNames: ["e1", "e2"] },
        ];

        expect(
            aggregateFunnelSteps(definitions, [
                row("e1", 7, 3),
                row("e2", 5, 2),
            ])
        ).toEqual([{ kind: "combined", value: 12, previousValue: 5 }]);
    });

    it("counts one event in every step that names it", () => {
        const definitions: FunnelStepDefinition[] = [
            { kind: "a", eventNames: ["started", "copied"] },
            { kind: "b", eventNames: ["shared", "copied"] },
        ];

        expect(
            aggregateFunnelSteps(definitions, [
                row("started", 2),
                row("copied", 3),
                row("shared", 4),
            ])
        ).toEqual([
            { kind: "a", value: 5, previousValue: 0 },
            { kind: "b", value: 7, previousValue: 0 },
        ]);
    });

    it("narrows a step by source and modal", () => {
        const definitions: FunnelStepDefinition[] = [
            { kind: "sourced", eventNames: ["e1"], sources: ["x"] },
            { kind: "modal", eventNames: ["e2"], modals: ["explorerDetail"] },
        ];

        expect(
            aggregateFunnelSteps(definitions, [
                row("e1", 1, 0, { source: "x" }),
                row("e1", 10, 0, { source: "y" }),
                row("e2", 2, 0, { modal: "explorerDetail" }),
                row("e2", 20, 0, { modal: "keypass" }),
            ])
        ).toEqual([
            { kind: "sourced", value: 1, previousValue: 0 },
            { kind: "modal", value: 2, previousValue: 0 },
        ]);
    });

    it("reports 0 for a step without rows", () => {
        expect(
            aggregateFunnelSteps([{ kind: "a", eventNames: ["e1"] }], [])
        ).toEqual([{ kind: "a", value: 0, previousValue: 0 }]);
    });
});

describe("sumMatchingRows", () => {
    it("ignores rows of other events", () => {
        expect(
            sumMatchingRows({ eventNames: ["e1"] }, [
                row("e1", 1, 2),
                row("e2", 10, 20),
            ])
        ).toEqual({ value: 1, previousValue: 2 });
    });
});

describe("currentTotalsBy", () => {
    it("groups current-window counts by the key and drops zero groups", () => {
        const totals = currentTotalsBy(
            [
                row("shared", 2, 0, { device: "mobile" }),
                row("copied", 3, 0, { device: "mobile" }),
                row("shared", 0, 9, { device: "desktop" }),
                row("viewed", 50, 0, { device: "tablet" }),
            ],
            ["shared", "copied"],
            "device"
        );

        expect(Object.fromEntries(totals)).toEqual({ mobile: 5 });
    });
});
