import { describe, expect, it, vi } from "vitest";
import { firstQuery } from "../../../../test/mock/queryLog";
import { PairingRepository } from "./PairingRepository";

const { queries } = vi.hoisted(() => ({
    queries: [] as { sql: string; params: unknown[] }[],
}));

vi.mock("@backend-infrastructure", async () =>
    (await import("../../../../test/mock/queryLog")).infrastructureWithQueryLog(
        queries
    )
);

describe("PairingRepository.markResolved", () => {
    it("resolves only a still-unresolved pairing and reports whether it won", async () => {
        const { sql } = await firstQuery(queries, () =>
            new PairingRepository().markResolved({
                pairingId: "pairing-1",
                wallet: "0x1111111111111111111111111111111111111111",
                authenticatorId: "credential-abc",
                targetUserAgent: "ua",
                targetName: "name",
            })
        );

        expect(sql).toMatch(
            /where \("device_pairing"\."pairing_id" = \$7 and "device_pairing"\."resolved_at" is null\) returning "pairing_id"$/
        );
    });
});
