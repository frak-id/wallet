import { describe, expect, it } from "vitest";
import {
    needsPageCheck,
    needsSilenceAlert,
    SDK_PAGE_CHECK_INTERVAL_MS,
    SDK_SILENCE_THRESHOLD_MS,
    type SdkActivityRecord,
    sdkActivityStatus,
    startOfUtcHour,
} from "./sdkActivity";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-17T12:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe("startOfUtcHour", () => {
    it.each([
        ["2026-12-18T08:00:00.200Z", "2026-12-18T08:00:00.000Z"],
        ["2026-12-18T07:59:59.999Z", "2026-12-18T07:00:00.000Z"],
        ["2026-12-18T08:00:00.000Z", "2026-12-18T08:00:00.000Z"],
        ["2026-12-31T23:59:59.999Z", "2026-12-31T23:00:00.000Z"],
    ])("rounds %s down to %s", (input, expected) => {
        expect(startOfUtcHour(new Date(input)).toISOString()).toBe(expected);
    });
});

function record(overrides: Partial<SdkActivityRecord> = {}): SdkActivityRecord {
    return {
        merchantId: "merchant-1",
        watchStartedAt: ago(30 * DAY),
        lastSeenAt: null,
        pageCheck: null,
        silenceAlertedAt: null,
        ...overrides,
    };
}

describe("sdkActivityStatus", () => {
    it("is active when the SDK was seen within the threshold", () => {
        const lastSeenAt = ago(DAY);
        expect(sdkActivityStatus(record({ lastSeenAt }), NOW)).toEqual({
            kind: "active",
            lastSeenAt,
        });
    });

    it("is pending while a never-seen merchant is watched for less than the threshold", () => {
        const watchStartedAt = ago(DAY);
        expect(sdkActivityStatus(record({ watchStartedAt }), NOW)).toEqual({
            kind: "pending",
            watchStartedAt,
        });
    });

    it("is silent from the watch start when the merchant was never seen", () => {
        const watchStartedAt = ago(SDK_SILENCE_THRESHOLD_MS);
        expect(sdkActivityStatus(record({ watchStartedAt }), NOW)).toEqual({
            kind: "silent",
            since: watchStartedAt,
            lastSeenAt: null,
        });
    });

    it("is silent from the last sighting once the threshold has passed", () => {
        const lastSeenAt = ago(5 * DAY);
        expect(sdkActivityStatus(record({ lastSeenAt }), NOW)).toEqual({
            kind: "silent",
            since: lastSeenAt,
            lastSeenAt,
        });
    });

    it("ignores the watch start once the merchant was seen", () => {
        const lastSeenAt = ago(DAY);
        const status = sdkActivityStatus(
            record({ lastSeenAt, watchStartedAt: ago(100 * DAY) }),
            NOW
        );
        expect(status.kind).toBe("active");
    });
});

describe("needsSilenceAlert", () => {
    it("alerts a silent merchant that was never seen and never alerted", () => {
        expect(needsSilenceAlert(record(), NOW)).toBe(true);
    });

    it("alerts a merchant seen once and silent since", () => {
        expect(
            needsSilenceAlert(record({ lastSeenAt: ago(6 * DAY) }), NOW)
        ).toBe(true);
    });

    it("does not alert an active or pending merchant", () => {
        expect(needsSilenceAlert(record({ lastSeenAt: ago(DAY) }), NOW)).toBe(
            false
        );
        expect(
            needsSilenceAlert(record({ watchStartedAt: ago(DAY) }), NOW)
        ).toBe(false);
    });

    it("does not alert twice for the same silence", () => {
        expect(
            needsSilenceAlert(record({ silenceAlertedAt: ago(DAY) }), NOW)
        ).toBe(false);
        expect(
            needsSilenceAlert(
                record({
                    lastSeenAt: ago(6 * DAY),
                    silenceAlertedAt: ago(2 * DAY),
                }),
                NOW
            )
        ).toBe(false);
    });

    it("alerts again when the merchant was seen again and went silent again", () => {
        expect(
            needsSilenceAlert(
                record({
                    lastSeenAt: ago(5 * DAY),
                    silenceAlertedAt: ago(20 * DAY),
                }),
                NOW
            )
        ).toBe(true);
    });
});

describe("needsPageCheck", () => {
    it("checks a silent merchant that was never checked", () => {
        expect(needsPageCheck(record(), NOW)).toBe(true);
    });

    it("does not check an active or pending merchant", () => {
        expect(needsPageCheck(record({ lastSeenAt: ago(DAY) }), NOW)).toBe(
            false
        );
        expect(needsPageCheck(record({ watchStartedAt: ago(DAY) }), NOW)).toBe(
            false
        );
    });

    it("skips a silent merchant checked within the interval", () => {
        const pageCheck = {
            result: "missing" as const,
            checkedAt: ago(SDK_PAGE_CHECK_INTERVAL_MS / 2),
        };
        expect(needsPageCheck(record({ pageCheck }), NOW)).toBe(false);
    });

    it("checks again once the last check is a day old", () => {
        const pageCheck = {
            result: "found" as const,
            checkedAt: ago(SDK_PAGE_CHECK_INTERVAL_MS),
        };
        expect(needsPageCheck(record({ pageCheck }), NOW)).toBe(true);
    });
});
