import { and, eq, gt, isNull, or } from "drizzle-orm";
import { campaignRulesTable } from "./schema";

export function isActiveCampaign(now: Date) {
    return and(
        eq(campaignRulesTable.status, "active"),
        or(
            isNull(campaignRulesTable.expiresAt),
            gt(campaignRulesTable.expiresAt, now)
        )
    );
}
