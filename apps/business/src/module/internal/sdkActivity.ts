import type { SdkActivityView } from "@frak-labs/backend-elysia/orchestration/schemas";
import { toDate } from "./format";

const STATUS_ORDER: Record<SdkActivityView["status"]["kind"], number> = {
    silent: 0,
    pending: 1,
    active: 2,
};

function statusAnchor({ status }: SdkActivityView): number {
    switch (status.kind) {
        case "silent":
            return toDate(status.since)?.getTime() ?? 0;
        case "pending":
            return toDate(status.watchStartedAt)?.getTime() ?? 0;
        case "active":
            return toDate(status.lastSeenAt)?.getTime() ?? 0;
    }
}

/** Silent first, then pending, then active; in each group brands with an active campaign first, then the longest quiet (or closest to silent). */
export function sortSdkActivity(
    merchants: readonly SdkActivityView[]
): SdkActivityView[] {
    return [...merchants].sort(
        (a, b) =>
            STATUS_ORDER[a.status.kind] - STATUS_ORDER[b.status.kind] ||
            Number(b.hasActiveCampaign) - Number(a.hasActiveCampaign) ||
            statusAnchor(a) - statusAnchor(b) ||
            a.name.localeCompare(b.name)
    );
}
