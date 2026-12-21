import { describe, expect, it } from "vitest";
import { resolveUploadError } from "./resolveUploadError";

const t = (key: string) => key;

describe("resolveUploadError", () => {
    it("is silent before any upload and after a success", () => {
        expect(resolveUploadError(undefined, t)).toBeNull();
        expect(resolveUploadError(null, t)).toBeNull();
        expect(
            resolveUploadError({ success: true, url: "https://x/y.png" }, t)
        ).toBeNull();
    });

    it("explains a rejected SVG instead of blaming size and format", () => {
        expect(
            resolveUploadError(
                {
                    success: false,
                    code: "UNSAFE_SVG",
                    error: "SVG rejected: the <font> element is not allowed",
                },
                t
            )
        ).toBe("appearance.upload.unsafeSvg");
    });

    it("tells the merchant an image was already uploaded", () => {
        expect(
            resolveUploadError(
                {
                    success: false,
                    code: "DUPLICATE_IMAGE",
                    error: "This image is already uploaded",
                },
                t
            )
        ).toBe("appearance.upload.duplicateImage");
    });

    it("names the accepted formats when the file type is refused", () => {
        expect(
            resolveUploadError(
                {
                    success: false,
                    code: "INVALID_MIME_TYPE",
                    error: "Invalid image type: image/bmp. Accepted: image/png",
                },
                t
            )
        ).toBe("appearance.upload.invalidMimeType");
    });

    it("keeps the generic message for any other failure", () => {
        expect(
            resolveUploadError(
                { success: false, code: "upload_failed", error: "x" },
                t
            )
        ).toBe("appearance.upload.failed");
        expect(
            resolveUploadError({ success: false, code: "constructor" }, t)
        ).toBe("appearance.upload.failed");
        expect(resolveUploadError({ success: false }, t)).toBe(
            "appearance.upload.failed"
        );
    });

    it("reports a non-object payload as a failed large upload", () => {
        expect(resolveUploadError("<html>413</html>", t)).toBe(
            "appearance.upload.failedLarge"
        );
    });
});
