export const SDK_SILENCE_THRESHOLD_MS = 4 * 24 * 60 * 60 * 1000;
export const SDK_PAGE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type SdkPageCheckResult = "found" | "missing" | "unreachable";
export type SdkPageCheck = { result: SdkPageCheckResult; checkedAt: Date };

export type SdkActivityRecord = {
    merchantId: string;
    watchStartedAt: Date;
    lastSeenAt: Date | null;
    pageCheck: SdkPageCheck | null;
    silenceAlertedAt: Date | null;
};

export type SdkActivityStatus =
    | { kind: "active"; lastSeenAt: Date }
    | { kind: "pending"; watchStartedAt: Date }
    | { kind: "silent"; since: Date; lastSeenAt: Date | null };

export function sdkActivityStatus(
    record: SdkActivityRecord,
    now: Date
): SdkActivityStatus {
    const since = record.lastSeenAt ?? record.watchStartedAt;
    if (now.getTime() - since.getTime() >= SDK_SILENCE_THRESHOLD_MS) {
        return { kind: "silent", since, lastSeenAt: record.lastSeenAt };
    }
    return record.lastSeenAt
        ? { kind: "active", lastSeenAt: record.lastSeenAt }
        : { kind: "pending", watchStartedAt: record.watchStartedAt };
}

export function needsSilenceAlert(
    record: SdkActivityRecord,
    now: Date
): boolean {
    const status = sdkActivityStatus(record, now);
    if (status.kind !== "silent") return false;
    return (
        record.silenceAlertedAt === null ||
        record.silenceAlertedAt < status.since
    );
}

export function needsPageCheck(record: SdkActivityRecord, now: Date): boolean {
    if (sdkActivityStatus(record, now).kind !== "silent") return false;
    const { pageCheck } = record;
    return (
        pageCheck === null ||
        now.getTime() - pageCheck.checkedAt.getTime() >=
            SDK_PAGE_CHECK_INTERVAL_MS
    );
}
