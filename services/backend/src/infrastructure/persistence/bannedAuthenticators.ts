import { LRUCache } from "lru-cache";
import { bannedAuthenticatorsTable } from "../../domain/auth/db/schema";
import { log } from "../external/logger";
import { getLibsqlDb } from "./libsql";

const cache = new LRUCache<"ids", ReadonlySet<string>>({
    max: 1,
    ttl: 60_000,
    allowStale: true,
    fetchMethod: async (_key, previous) => {
        try {
            const rows = await getLibsqlDb()
                .select({ id: bannedAuthenticatorsTable.authenticatorId })
                .from(bannedAuthenticatorsTable);
            return new Set(rows.map((row) => row.id));
        } catch (error) {
            log.error(
                { err: error },
                "Unable to load the banned authenticators"
            );
            return previous ?? new Set<string>();
        }
    },
});

/** Banned credential ids. Never rejects: an outage keeps the last list, or an empty one. */
export async function getBannedAuthenticatorIds(): Promise<
    ReadonlySet<string>
> {
    return (await cache.fetch("ids")) ?? new Set();
}
