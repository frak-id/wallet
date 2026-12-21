import { describe, expect, test, vi } from "vitest";
import { resolvePrimaryShareAction } from "./shareActions";

describe("resolvePrimaryShareAction", () => {
    test("uses the share handler when native sharing is available", () => {
        const handleShare = vi.fn();
        const handleCopy = vi.fn();
        expect(resolvePrimaryShareAction(true, handleShare, handleCopy)).toBe(
            handleShare
        );
    });

    test("falls back to copy when native sharing is unavailable", () => {
        const handleShare = vi.fn();
        const handleCopy = vi.fn();
        expect(resolvePrimaryShareAction(false, handleShare, handleCopy)).toBe(
            handleCopy
        );
    });
});
