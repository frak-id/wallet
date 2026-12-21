import { db, type PgTx } from "@backend-infrastructure";
import { HttpError, isUniqueViolation } from "@backend-utils";
import { and, arrayContains, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { LRUCache } from "lru-cache";
import type { Address, Hex } from "viem";
import { merchantsTable } from "../db/schema";
import { listedOnExplorerSql } from "../explorerListing";
import type {
    ExplorerConfig,
    MerchantAccountingInfo,
    SdkConfig,
} from "../schemas";

type MerchantInsert = typeof merchantsTable.$inferInsert;
export type MerchantSelect = typeof merchantsTable.$inferSelect;

export class MerchantRepository {
    private readonly domainCache = new LRUCache<
        string,
        { value: MerchantSelect | null }
    >({
        max: 256,
        ttl: 60 * 60 * 1000,
    });

    private readonly productIdCache = new LRUCache<
        string,
        { value: MerchantSelect | null }
    >({
        max: 256,
        ttl: 60 * 60 * 1000,
    });

    private readonly idCache = new LRUCache<
        string,
        { value: MerchantSelect | null }
    >({
        max: 256,
        ttl: 60 * 60 * 1000,
    });

    private readonly bankAddressCache = new LRUCache<
        string,
        { value: Address | null }
    >({
        max: 512,
        ttl: 5 * 60 * 1000,
    });

    private readonly defaultRewardTokenCache = new LRUCache<
        string,
        { value: Address | null }
    >({
        max: 512,
        ttl: 5 * 60 * 1000,
    });

    /** As short as the explorer list cache: an admin hide is written on one pod only. */
    private readonly explorerListedCache = new LRUCache<
        string,
        { value: boolean }
    >({
        max: 1024,
        ttl: 30 * 1000,
    });

    async findById(id: string): Promise<MerchantSelect | null> {
        const cached = this.idCache.get(id);
        if (cached) {
            return cached.value;
        }
        return this.findByIdFresh(id);
    }

    /** Skips `idCache`, which a write on another pod never clears, and refreshes it. */
    async findByIdFresh(id: string): Promise<MerchantSelect | null> {
        const result = await db.query.merchantsTable.findFirst({
            where: eq(merchantsTable.id, id),
        });
        const value = result ?? null;
        this.idCache.set(id, { value });
        return value;
    }

    async isExplorerListed(id: string): Promise<boolean> {
        const cached = this.explorerListedCache.get(id);
        if (cached) {
            return cached.value;
        }

        const rows = await db
            .select({ id: merchantsTable.id })
            .from(merchantsTable)
            .where(and(eq(merchantsTable.id, id), listedOnExplorerSql()))
            .limit(1);
        const value = rows.length > 0;
        this.explorerListedCache.set(id, { value });
        return value;
    }

    async findByIds(ids: string[]): Promise<MerchantSelect[]> {
        if (ids.length === 0) return [];

        const uncachedIds: string[] = [];
        const cachedResults: MerchantSelect[] = [];

        for (const id of ids) {
            const cached = this.idCache.get(id);
            if (cached?.value) {
                cachedResults.push(cached.value);
            } else if (!cached) {
                uncachedIds.push(id);
            }
        }

        if (uncachedIds.length === 0) {
            return cachedResults;
        }

        const dbResults = await db
            .select()
            .from(merchantsTable)
            .where(inArray(merchantsTable.id, uncachedIds));

        for (const merchant of dbResults) {
            this.idCache.set(merchant.id, { value: merchant });
        }

        const fetchedIds = new Set(dbResults.map((m) => m.id));
        for (const id of uncachedIds) {
            if (!fetchedIds.has(id)) {
                this.idCache.set(id, { value: null });
            }
        }

        return [...cachedResults, ...dbResults];
    }

    async getBankAddresses(
        merchantIds: string[]
    ): Promise<Map<string, Address>> {
        if (merchantIds.length === 0) return new Map();

        const result = new Map<string, Address>();
        const uncachedIds: string[] = [];

        for (const id of merchantIds) {
            const cached = this.bankAddressCache.get(id);
            if (cached) {
                if (cached.value) {
                    result.set(id, cached.value);
                }
            } else {
                uncachedIds.push(id);
            }
        }

        if (uncachedIds.length === 0) {
            return result;
        }

        const merchants = await this.findByIds(uncachedIds);

        for (const merchant of merchants) {
            this.bankAddressCache.set(merchant.id, {
                value: merchant.bankAddress,
            });
            if (merchant.bankAddress) {
                result.set(merchant.id, merchant.bankAddress);
            }
        }

        const foundIds = new Set(merchants.map((m) => m.id));
        for (const id of uncachedIds) {
            if (!foundIds.has(id)) {
                this.bankAddressCache.set(id, { value: null });
            }
        }

        return result;
    }

    async getDefaultRewardToken(merchantId: string): Promise<Address | null> {
        const cached = this.defaultRewardTokenCache.get(merchantId);
        if (cached) {
            return cached.value;
        }

        const merchant = await this.findById(merchantId);
        const value = merchant?.defaultRewardToken ?? null;
        this.defaultRewardTokenCache.set(merchantId, { value });
        return value;
    }

    async findByDomain(domain: string): Promise<MerchantSelect | null> {
        const cached = this.domainCache.get(domain);
        if (cached) {
            return cached.value;
        }

        const result = await db.query.merchantsTable.findFirst({
            where: eq(merchantsTable.domain, domain),
        });
        const value = result ?? null;
        // A miss stays short: another pod may register this domain, and only its own cache is cleared.
        this.domainCache.set(
            domain,
            { value },
            value ? undefined : { ttl: 60_000 }
        );
        return value;
    }

    async findByProductId(productId: Hex): Promise<MerchantSelect | null> {
        const cached = this.productIdCache.get(productId);
        if (cached) {
            return cached.value;
        }

        const result = await db.query.merchantsTable.findFirst({
            where: eq(merchantsTable.productId, productId),
        });
        const value = result ?? null;
        this.productIdCache.set(productId, { value });
        return value;
    }

    async findByOwnerWallet(wallet: Address): Promise<MerchantSelect[]> {
        return db.query.merchantsTable.findMany({
            where: eq(merchantsTable.ownerWallet, wallet),
        });
    }

    async findByOwnerAccount(accountId: string): Promise<MerchantSelect[]> {
        return db.query.merchantsTable.findMany({
            where: eq(merchantsTable.ownerAccountId, accountId),
        });
    }

    /**
     * Returns merchant rows — used only by the platform-admin /my endpoint.
     * Capped at 500 rows; revisit with cursor pagination if merchant count
     * grows beyond that.
     */
    async findAll(): Promise<MerchantSelect[]> {
        return db.query.merchantsTable.findMany({ limit: 500 });
    }

    private invalidateCache(merchant: MerchantSelect): void {
        this.idCache.delete(merchant.id);
        this.domainCache.delete(merchant.domain);
        this.bankAddressCache.delete(merchant.id);
        this.defaultRewardTokenCache.delete(merchant.id);
        this.explorerListedCache.delete(merchant.id);
        if (merchant.productId) {
            this.productIdCache.delete(merchant.productId);
        }
    }

    /**
     * Public invalidation entry-point keyed by merchant id only. Used by the
     * wallet merge flow, which mutates `merchants` / `merchant_admins` rows
     * directly via the transaction and needs to evict caches without having
     * the full merchant row in hand.
     *
     * Reads the existing cache entry (if any) to fan out the secondary caches
     * (`domain`, `productId`) deterministically; falls back to dropping only
     * the id-keyed caches when the row is not cached yet.
     */
    invalidateCachesById(id: string): void {
        const cached = this.idCache.get(id);
        if (cached?.value) {
            this.invalidateCache(cached.value);
            return;
        }
        this.idCache.delete(id);
        this.bankAddressCache.delete(id);
        this.defaultRewardTokenCache.delete(id);
        this.explorerListedCache.delete(id);
    }

    /**
     * `merchants.domain` is UNIQUE — the existence check in
     * `MerchantRegistrationService.register` closes most of the race, but a
     * genuine race between two concurrent registrations (e.g. two Shopify
     * shop admins clicking "Connect" at once) can still hit the insert.
     * Catch the unique-violation and surface the same 409 the pre-check
     * throws so callers have one error shape to handle either way.
     */
    async create(merchant: MerchantInsert): Promise<MerchantSelect> {
        try {
            const [result] = await db
                .insert(merchantsTable)
                .values(merchant)
                .returning();
            if (!result) {
                throw new Error("Failed to create merchant");
            }
            // Lookups made before registration cached a miss for this domain.
            this.invalidateCache(result);
            return result;
        } catch (error) {
            if (isUniqueViolation(error)) {
                throw HttpError.conflict(
                    "DOMAIN_ALREADY_REGISTERED",
                    "Merchant already registered for this domain"
                );
            }
            throw error;
        }
    }

    /**
     * Skips cache invalidation when `tx` is supplied: invalidating before the
     * enclosing transaction commits could let a reader repopulate the cache
     * from pre-commit state. Caller owns post-commit invalidation.
     */
    private async applyUpdate(
        id: string,
        set: PgUpdateSetSource<typeof merchantsTable>,
        tx?: PgTx
    ): Promise<MerchantSelect | null> {
        const runner = tx ?? db;
        const [result] = await runner
            .update(merchantsTable)
            .set(set)
            .where(eq(merchantsTable.id, id))
            .returning();
        if (result && !tx) {
            this.invalidateCache(result);
        }
        return result ?? null;
    }

    /**
     * Reassign ownership to a new wallet-identified or account-identified
     * owner (§7.5: ownership transfer to/from walletless accounts). The
     * previous owner's identity on the axis NOT provided is cleared — a new
     * owner's other axis (if any) is re-linked lazily on their next
     * login/backfill run.
     */
    async updateOwner(
        id: string,
        newOwner: { wallet: Address } | { accountId: string },
        tx?: PgTx
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(
            id,
            {
                ownerWallet: "wallet" in newOwner ? newOwner.wallet : null,
                ownerAccountId:
                    "accountId" in newOwner ? newOwner.accountId : null,
                updatedAt: new Date(),
            },
            tx
        );
    }

    async updateBankAddress(
        id: string,
        bankAddress: Address
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, { bankAddress, updatedAt: new Date() });
    }

    async update(
        id: string,
        fields: Partial<Pick<MerchantInsert, "name" | "defaultRewardToken">>
    ): Promise<MerchantSelect | null> {
        const updates = Object.fromEntries(
            Object.entries(fields).filter(([_, v]) => v !== undefined)
        );
        if (Object.keys(updates).length === 0) return this.findById(id);

        return this.applyUpdate(id, { ...updates, updatedAt: new Date() });
    }

    async updateExplorer(
        id: string,
        { config, enabled }: { config?: ExplorerConfig; enabled?: boolean }
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            ...(config !== undefined && { explorerConfig: config }),
            ...(enabled !== undefined && {
                explorerEnabledAt: enabled ? new Date() : null,
            }),
            updatedAt: new Date(),
        });
    }

    async setExplorerHidden(
        id: string,
        hidden: boolean
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            explorerHiddenAt: hidden
                ? sql`COALESCE(${merchantsTable.explorerHiddenAt}, now())`
                : null,
            updatedAt: new Date(),
        });
    }

    async updateSdkConfig(
        id: string,
        config: SdkConfig
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            sdkConfig: config,
            updatedAt: new Date(),
        });
    }

    async updateAccountingInfo(
        id: string,
        accountingInfo: Partial<MerchantAccountingInfo>
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            accountingInfo,
            updatedAt: new Date(),
        });
    }

    async addAllowedDomain(
        id: string,
        domain: string
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            allowedDomains: sql`array_append(
                    array_remove(${merchantsTable.allowedDomains}, ${domain}),
                    ${domain}
                )`,
            updatedAt: new Date(),
        });
    }

    async setAllowedDomains(
        id: string,
        domains: string[]
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            allowedDomains: domains,
            updatedAt: new Date(),
        });
    }

    /** Takes an already-normalized `platform:packageId` key. */
    async addAllowedPackageId(
        id: string,
        packageKey: string
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            allowedPackageIds: sql`array_append(
                    array_remove(${merchantsTable.allowedPackageIds}, ${packageKey}),
                    ${packageKey}
                )`,
            updatedAt: new Date(),
        });
    }

    async setAllowedPackageIds(
        id: string,
        packageKeys: string[]
    ): Promise<MerchantSelect | null> {
        return this.applyUpdate(id, {
            allowedPackageIds: packageKeys,
            updatedAt: new Date(),
        });
    }

    async findByAllowedDomain(domain: string): Promise<MerchantSelect | null> {
        const result = await db.query.merchantsTable.findFirst({
            where: arrayContains(merchantsTable.allowedDomains, [domain]),
        });
        return result ?? null;
    }

    /** Takes an already-normalized `platform:packageId` key. */
    async findByAllowedPackageId(
        packageKey: string
    ): Promise<MerchantSelect | null> {
        const result = await db.query.merchantsTable.findFirst({
            where: arrayContains(merchantsTable.allowedPackageIds, [
                packageKey,
            ]),
        });
        return result ?? null;
    }
}
