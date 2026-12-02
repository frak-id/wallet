import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStoredId } from "./storedId";

describe("getStoredId", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("mints an id once and persists it under the key", () => {
        const id = getStoredId("test_id");
        expect(id).toMatch(/.+/);
        expect(getStoredId("test_id")).toBe(id);
        expect(window.localStorage.getItem("test_id")).toBe(id);
    });

    it("reuses an id already in storage", () => {
        window.localStorage.setItem("test_id", "stored");
        expect(getStoredId("test_id")).toBe("stored");
    });

    it("keeps one in-memory id per key when storage throws", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        const id = getStoredId("blocked_id");
        expect(getStoredId("blocked_id")).toBe(id);
        expect(getStoredId("other_id")).not.toBe(id);
    });

    it("keeps one in-memory id when only writes fail", () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("quota");
        });
        const id = getStoredId("quota_id");
        expect(getStoredId("quota_id")).toBe(id);
    });
});
