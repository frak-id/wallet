import { describe, expect, it } from "vitest";
import {
    changedFields,
    type RemoteEndpoint,
    type WantedEndpoint,
} from "./postHogEndpointDiff";

const wanted: WantedEndpoint = {
    name: "explorer_card_views",
    description: "views",
    query: { kind: "HogQLQuery", query: "SELECT 1", variables: {} },
    data_freshness_seconds: 21600,
    is_active: true,
    is_materialized: true,
};

function remoteOf(overrides: Partial<RemoteEndpoint>): RemoteEndpoint {
    return {
        name: wanted.name,
        description: wanted.description,
        query: wanted.query,
        data_freshness_seconds: wanted.data_freshness_seconds,
        is_active: wanted.is_active,
        is_materialized: wanted.is_materialized,
        ...overrides,
    };
}

describe("changedFields", () => {
    it("treats an enabled but not yet run materialization as up to date", () => {
        const remote = remoteOf({
            is_materialized: false,
            materialization: { enabled: true },
        });

        expect(changedFields(remote, wanted)).toEqual([]);
    });

    it("reports is_materialized when the materialization is disabled", () => {
        const remote = remoteOf({
            is_materialized: true,
            materialization: { enabled: false },
        });

        expect(changedFields(remote, wanted)).toEqual(["is_materialized"]);
    });

    it("falls back to is_materialized without a materialization object", () => {
        expect(
            changedFields(
                remoteOf({ is_materialized: false, materialization: null }),
                wanted
            )
        ).toEqual(["is_materialized"]);
        expect(
            changedFields(remoteOf({ is_materialized: true }), wanted)
        ).toEqual([]);
    });

    it("reports the query and plain fields that differ", () => {
        const remote = remoteOf({
            query: { kind: "HogQLQuery", query: "SELECT 2", variables: {} },
            description: "old",
            data_freshness_seconds: 900,
        });

        expect(changedFields(remote, wanted)).toEqual([
            "query",
            "description",
            "data_freshness_seconds",
        ]);
    });
});
