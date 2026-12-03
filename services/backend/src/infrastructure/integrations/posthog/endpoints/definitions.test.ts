import { describe, expect, it } from "vitest";
import {
    campaignOverviewEndpoint,
    postHogEndpointDefinitions,
} from "./definitions";

function referencedVariables(query: string): string[] {
    const names = [...query.matchAll(/\{variables\.(\w+)\}/g)].map(
        (match) => match[1]
    );
    return [...new Set(names)].sort();
}

describe("postHogEndpointDefinitions", () => {
    it.each(
        postHogEndpointDefinitions.map((definition) => [
            definition.name,
            definition,
        ])
    )(
        "%s declares exactly the variables its SQL references",
        (_, definition) => {
            expect(referencedVariables(definition.query)).toEqual(
                definition.variables.map((variable) => variable.codeName).sort()
            );
        }
    );

    it("materializes only endpoints without variables", () => {
        for (const definition of postHogEndpointDefinitions) {
            if (!definition.isMaterialized) continue;
            expect(definition.variables).toHaveLength(0);
        }
    });

    it("qualifies the ambassadors filter, which '' AS event would otherwise shadow", () => {
        const ambassadors =
            campaignOverviewEndpoint.query.split("UNION ALL")[1] ?? "";
        expect(ambassadors).toContain("AND events.event IN (");
        expect(ambassadors).not.toMatch(/AND event IN/);
    });

    it("sorts the ambassadors row ahead of the event rows the LIMIT may cut", () => {
        expect("ambassadors" < "event").toBe(true);
        expect(campaignOverviewEndpoint.query).toMatch(
            /\)\nORDER BY row_kind, current_value DESC\nLIMIT 10000$/
        );
    });
});
