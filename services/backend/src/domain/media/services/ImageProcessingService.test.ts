import { HttpError } from "@backend-utils";
import { describe, expect, it } from "vitest";
import { ImageProcessingService } from "./ImageProcessingService";

const service = new ImageProcessingService();

function svgFile(markup: string): File {
    return new File([markup], "logo.svg", { type: "image/svg+xml" });
}

describe("ImageProcessingService.process (SVG)", () => {
    it("stores a safe SVG byte-for-byte", async () => {
        const markup =
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>';
        const processed = await service.process(svgFile(markup), "logo");
        expect(processed.contentType).toBe("image/svg+xml");
        expect(processed.canonical.toString("utf8")).toBe(markup);
        expect(processed.downscales).toEqual([]);
    });

    it("rejects an SVG carrying a script with a 400", async () => {
        const upload = service.process(
            svgFile(
                '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(document.domain)</script></svg>'
            ),
            "logo"
        );
        await expect(upload).rejects.toBeInstanceOf(HttpError);
        await expect(upload).rejects.toMatchObject({
            status: 400,
            code: "UNSAFE_SVG",
        });
    });
});
