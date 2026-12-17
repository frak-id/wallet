import { beforeEach, describe, expect, it, vi } from "vitest";
import { SdkActivityRepository } from "./SdkActivityRepository";

const { missing, values } = vi.hoisted(() => ({
    missing: vi.fn(),
    values: vi.fn(),
}));

vi.mock("@backend-infrastructure", () => ({
    db: {
        select: () => ({
            from: () => ({ leftJoin: () => ({ where: missing }) }),
        }),
        insert: () => ({
            values: (rows: unknown) => {
                values(rows);
                return { onConflictDoNothing: () => Promise.resolve() };
            },
        }),
    },
}));

describe("SdkActivityRepository.startWatchingNewMerchants", () => {
    beforeEach(() => {
        missing.mockReset();
        values.mockReset();
    });

    it("starts each merchant that has no row at the given time", async () => {
        const now = new Date("2026-12-01T08:00:00.000Z");
        missing.mockResolvedValue([
            { merchantId: "m-1" },
            { merchantId: "m-2" },
        ]);

        await new SdkActivityRepository().startWatchingNewMerchants(now);

        expect(values).toHaveBeenCalledWith([
            { merchantId: "m-1", watchStartedAt: now },
            { merchantId: "m-2", watchStartedAt: now },
        ]);
    });

    it("writes nothing when every merchant already has a row", async () => {
        missing.mockResolvedValue([]);

        await new SdkActivityRepository().startWatchingNewMerchants(new Date());

        expect(values).not.toHaveBeenCalled();
    });
});
