import { and, isNotNull, isNull } from "drizzle-orm";
import { merchantsTable } from "./db/schema";

export function isExplorerListed(merchant: {
    explorerEnabledAt: Date | null;
    explorerHiddenAt: Date | null;
}): boolean {
    return (
        merchant.explorerEnabledAt !== null &&
        merchant.explorerHiddenAt === null
    );
}

export function listedOnExplorerSql() {
    return and(
        isNotNull(merchantsTable.explorerEnabledAt),
        isNull(merchantsTable.explorerHiddenAt)
    );
}
