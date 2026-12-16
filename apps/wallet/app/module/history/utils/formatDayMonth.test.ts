import { describe, expect, test } from "vitest";
import { formatDayMonth } from "./formatDayMonth";

const NOW = new Date("2026-06-15T12:00:00Z").getTime();

describe("formatDayMonth", () => {
    test("leaves the year out for a date in the current year", () => {
        const march = new Date("2026-03-12T12:00:00Z").getTime();

        expect(formatDayMonth(march, "en", NOW)).toBe("March 12");
    });

    test("adds the year for a date in another year", () => {
        const march = new Date("2025-03-12T12:00:00Z").getTime();

        expect(formatDayMonth(march, "en", NOW)).toBe("March 12, 2025");
    });
});
