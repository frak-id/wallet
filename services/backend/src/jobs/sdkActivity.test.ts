import { afterEach, describe, expect, it, vi } from "vitest";

const { register, MutexCron } = vi.hoisted(() => ({
    register: vi.fn(),
    MutexCron: vi.fn(),
}));

vi.mock("./registry", () => ({ CronRegistry: { register } }));
vi.mock("../utils/mutexCron", () => ({ MutexCron }));
vi.mock("../orchestration", () => ({ OrchestrationContext: {} }));
vi.mock("../infrastructure/persistence/postgres", () => ({
    tryWithAdvisoryLock: vi.fn(),
}));

async function loadJobWith(inProd: boolean) {
    vi.resetModules();
    vi.doMock("@frak-labs/app-essentials", () => ({
        isRunningInProd: inProd,
    }));
    await import("./sdkActivity");
}

describe("sdkActivity job", () => {
    afterEach(() => {
        vi.clearAllMocks();
        vi.doUnmock("@frak-labs/app-essentials");
    });

    it("is scheduled daily at 08:00 in production", async () => {
        await loadJobWith(true);

        expect(MutexCron).toHaveBeenCalledWith(
            expect.objectContaining({
                name: "sdkActivity",
                pattern: "0 8 * * *",
            })
        );
        expect(register).toHaveBeenCalledTimes(1);
    });

    it("is not scheduled outside production", async () => {
        await loadJobWith(false);

        expect(MutexCron).not.toHaveBeenCalled();
        expect(register).not.toHaveBeenCalled();
    });
});
