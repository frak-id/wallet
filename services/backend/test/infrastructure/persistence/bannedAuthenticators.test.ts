import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { load, logError } = vi.hoisted(() => ({
    load: vi.fn(),
    logError: vi.fn(),
}));

vi.mock("../../../src/infrastructure/persistence/libsql", () => ({
    getLibsqlDb: () => ({ select: () => ({ from: load }) }),
}));
vi.mock("../../../src/infrastructure/external/logger", () => ({
    log: { error: logError },
}));

const rows = (...ids: string[]) => ids.map((id) => ({ id }));

describe("getBannedAuthenticatorIds", () => {
    let now = 0;
    let getIds: () => Promise<ReadonlySet<string>>;

    beforeEach(async () => {
        now = 1_000_000;
        vi.spyOn(performance, "now").mockImplementation(() => now);
        load.mockReset();
        vi.resetModules();
        ({ getBannedAuthenticatorIds: getIds } = await import(
            "../../../src/infrastructure/persistence/bannedAuthenticators"
        ));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    // lru-cache memoises `performance.now()` until its own 1 ms timer fires.
    async function advance(ms: number) {
        now += ms;
        await new Promise((resolve) => setTimeout(resolve, 2));
    }

    const ids = async () => [...(await getIds())];

    it("shares one load and serves it from memory for a minute", async () => {
        load.mockResolvedValue(rows("banned-credential"));

        await Promise.all([getIds(), getIds()]);
        await advance(59_000);

        expect(await ids()).toEqual(["banned-credential"]);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("serves the stale list while reloading", async () => {
        load.mockResolvedValueOnce(rows("banned-credential"));
        await getIds();
        const reload = Promise.withResolvers<{ id: string }[]>();
        load.mockReturnValueOnce(reload.promise);
        await advance(61_000);

        expect(await ids()).toEqual(["banned-credential"]);

        reload.resolve(rows("other-banned-credential"));
        await advance(0);
        expect(await ids()).toEqual(["other-banned-credential"]);
    });

    it("keeps the last list when a reload fails, then retries", async () => {
        load.mockResolvedValueOnce(rows("banned-credential"));
        await getIds();
        load.mockRejectedValueOnce(new Error("unreachable"));
        await advance(61_000);
        await getIds();
        await advance(0);

        expect(await ids()).toEqual(["banned-credential"]);
        expect(logError).toHaveBeenCalledTimes(1);

        load.mockResolvedValue(rows());
        await advance(61_000);
        await getIds();
        await advance(0);
        expect(await ids()).toEqual([]);
    });

    it("is empty for a minute when the first load fails, then recovers", async () => {
        load.mockRejectedValueOnce(new Error("unreachable"));

        expect(await ids()).toEqual([]);
        expect(await ids()).toEqual([]);
        expect(load).toHaveBeenCalledTimes(1);
        expect(logError).toHaveBeenCalledTimes(1);

        load.mockResolvedValue(rows("banned-credential"));
        await advance(61_000);
        await getIds();
        await advance(0);
        expect(await ids()).toEqual(["banned-credential"]);
    });
});
