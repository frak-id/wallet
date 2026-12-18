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
