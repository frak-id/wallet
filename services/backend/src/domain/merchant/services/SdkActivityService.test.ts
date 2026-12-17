import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SdkActivityRepository } from "../repositories/SdkActivityRepository";
import { SdkActivityService } from "./SdkActivityService";

vi.mock("@backend-infrastructure", () => ({
    log: { error: vi.fn() },
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

function createService(recordSeen = vi.fn().mockResolvedValue(undefined)) {
    const repository = { recordSeen } as unknown as SdkActivityRepository;
    return { recordSeen, service: new SdkActivityService(repository) };
}

describe("SdkActivityService.recordSeen", () => {
    it("writes once for a burst of sightings of the same merchant", () => {
        const { service, recordSeen } = createService();

        service.recordSeen("merchant-1");
        service.recordSeen("merchant-1");
        service.recordSeen("merchant-1");

        expect(recordSeen).toHaveBeenCalledTimes(1);
    });

    it("writes for each distinct merchant", () => {
        const { service, recordSeen } = createService();

        service.recordSeen("merchant-1");
        service.recordSeen("merchant-2");

        expect(recordSeen).toHaveBeenCalledTimes(2);
    });

    describe("after a failed write", () => {
        let clock = 1_000_000;
        beforeEach(() => {
            vi.spyOn(performance, "now").mockImplementation(() => clock);
        });
        afterEach(() => {
            vi.restoreAllMocks();
        });

        function failOnce() {
            const recordSeen = vi
                .fn()
                .mockRejectedValueOnce(new Error("db down"))
                .mockResolvedValue(undefined);
            return createService(recordSeen);
        }

        it("does not retry on the very next sighting", async () => {
            const { service, recordSeen } = failOnce();

            service.recordSeen("merchant-1");
            await flush();
            service.recordSeen("merchant-1");

            expect(recordSeen).toHaveBeenCalledTimes(1);
        });

        it("retries once the short backoff has passed", async () => {
            const { service, recordSeen } = failOnce();

            service.recordSeen("merchant-1");
            await flush();
            clock += 61 * 1000;
            await flush();
            service.recordSeen("merchant-1");

            expect(recordSeen).toHaveBeenCalledTimes(2);
        });
    });
});
