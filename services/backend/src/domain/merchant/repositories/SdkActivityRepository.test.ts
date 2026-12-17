import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SdkActivityRepository } from "./SdkActivityRepository";

const { missing, values, setValues, updateWhere } = vi.hoisted(() => ({
    missing: vi.fn(),
    values: vi.fn(),
    setValues: vi.fn(),
    updateWhere: vi.fn(),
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
        update: () => ({
            set: (changes: unknown) => {
                setValues(changes);
                return {
                    where: (condition: unknown) => {
                        updateWhere(condition);
                        return Promise.resolve();
                    },
                };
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

describe("SdkActivityRepository.restartWatchUntilLive", () => {
    const now = new Date("2026-12-17T10:00:00.000Z");

    beforeEach(() => {
        setValues.mockReset();
        updateWhere.mockReset();
    });

    function restartedWhere() {
        return new PgDialect().sqlToQuery(updateWhere.mock.calls[0]?.[0]);
    }

    it("restarts the watch of every never-seen merchant that is not live", async () => {
        await new SdkActivityRepository().restartWatchUntilLive(
            ["live-1", "live-2"],
            now
        );

        const { sql, params } = restartedWhere();
        expect(setValues).toHaveBeenCalledWith({ watchStartedAt: now });
        expect(sql).toContain('"last_seen_at" is null');
        expect(sql).toContain('"merchant_id" not in ($1, $2)');
        expect(params).toEqual(["live-1", "live-2"]);
    });

    it("restarts the watch of every never-seen merchant when none is live", async () => {
        await new SdkActivityRepository().restartWatchUntilLive([], now);

        const { sql, params } = restartedWhere();
        expect(sql).toContain('"last_seen_at" is null');
        expect(sql).not.toContain("not in");
        expect(params).toEqual([]);
    });
});
