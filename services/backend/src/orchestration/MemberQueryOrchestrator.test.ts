import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemberQueryOrchestrator } from "./MemberQueryOrchestrator";

const { unsafe } = vi.hoisted(() => ({ unsafe: vi.fn() }));

vi.mock("../infrastructure/persistence/postgres", async () => {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = { unsafe, options: { parsers: {}, serializers: {} } };
    return { db: drizzle({ client: client as never }) };
});

const statements = () =>
    unsafe.mock.calls.map((call) => (call[0] as string).replace(/\s+/g, " "));

function answer(rows: unknown[][]) {
    return Object.assign([...rows], { values: async () => rows });
}

describe("MemberQueryOrchestrator", () => {
    const orchestrator = new MemberQueryOrchestrator({
        getTokenPrice: vi.fn(),
    } as never);

    beforeEach(() => {
        unsafe.mockReset();
        unsafe.mockImplementation((text: string) =>
            text.startsWith(
                'select count(distinct "identity_nodes"."group_id")'
            )
                ? answer([[1]])
                : answer([])
        );
    });

    it("aggregates interactions and rewards apart, so neither multiplies the other", async () => {
        await orchestrator.queryMembers(["merchant-1"], {});

        const members = statements().find((text) =>
            text.includes('"reward_stats"')
        );
        expect(members).toMatch(
            /inner join \(select .* from "interaction_logs" .* group by "interaction_logs"."identity_group_id"\) "interaction_stats"/
        );
        expect(members).toMatch(
            /left join \(select .* from "asset_logs" .* group by "asset_logs"."identity_group_id"\) "reward_stats"/
        );
        expect(members).not.toMatch(
            /from "identity_nodes" inner join "interaction_logs"/
        );
    });

    it("sums only the rewards earned: no cancelled row, no reserved plan step", async () => {
        await orchestrator.queryMembers(["merchant-1"], {});

        const members = statements().find((text) =>
            text.includes('"reward_stats"')
        );
        expect(members).toContain('"asset_logs"."cancelled_at" is null');
        expect(members).toContain(
            'NOT ("asset_logs"."plan_step" IS NOT NULL AND "asset_logs"."held_at" IS NOT NULL AND "asset_logs"."released_at" IS NULL)'
        );
    });

    it("filters on the interaction count of the group, not of the joined rows", async () => {
        await orchestrator.countMembers(["merchant-1"], {
            interactions: { min: 2 },
        });

        expect(statements()[0]).toContain('"total_interactions" >= $');
        expect(statements()[0]).not.toContain("having");
    });

    it("resolves each wallet of the audience once", async () => {
        await orchestrator.resolveWallets(["merchant-1"], {});

        expect(statements()[0]).toMatch(
            /^select distinct "identity_nodes"."identity_value"/
        );
    });
});
