import { beforeEach, describe, expect, it, vi } from "vitest";

const write = vi.hoisted(() => vi.fn());

vi.mock("bun", () => ({
    S3Client: class {
        write = write;
    },
}));

import { MediaStorageRepository } from "./MediaStorageRepository";

describe("MediaStorageRepository.upload", () => {
    beforeEach(() => {
        write.mockReset();
        write.mockResolvedValue(0);
    });

    it("stores an SVG as an attachment", async () => {
        await new MediaStorageRepository().upload({
            merchantId: "m1",
            type: "logo",
            canonical: Buffer.from("<svg/>"),
            downscales: [],
            contentType: "image/svg+xml",
        });

        expect(write).toHaveBeenCalledExactlyOnceWith(
            "m1/logo.svg",
            expect.anything(),
            { type: "image/svg+xml", contentDisposition: "attachment" }
        );
    });

    it("stores WebP variants inline, without Content-Disposition", async () => {
        await new MediaStorageRepository().upload({
            merchantId: "m1",
            type: "logo",
            canonical: Buffer.from("lg"),
            downscales: [
                { size: "sm", buffer: Buffer.from("sm") },
                { size: "md", buffer: Buffer.from("md") },
            ],
            contentType: "image/webp",
        });

        expect(write).toHaveBeenCalledTimes(3);
        for (const [key, , options] of write.mock.calls) {
            expect(key).toMatch(/^m1\/logo(-sm|-md)?\.webp$/);
            expect(options).toEqual({ type: "image/webp" });
        }
    });
});
