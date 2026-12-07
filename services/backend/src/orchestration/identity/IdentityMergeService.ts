import { db, eventEmitter, log, type PgTx } from "@backend-infrastructure";
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Address } from "viem";
import { affiliateAttributionTable } from "../../domain/affiliate/db/schema";
import { referralLinksTable } from "../../domain/attribution/db/schema";
import type { ReferralLinkRepository } from "../../domain/attribution/repositories/ReferralLinkRepository";
import {
    identityGroupsTable,
    identityNodesTable,
    type MergedGroup,
} from "../../domain/identity/db/schema";
import type { IdentityRepository } from "../../domain/identity/repositories/IdentityRepository";
import {
    instagramLinksTable,
    instagramPendingLinksTable,
} from "../../domain/instagram/db/schema";
import {
    pickSurvivingDeclaration,
    pickSurvivingLink,
    toDeclarationRow,
} from "../../domain/instagram/utils";
import {
    merchantAdminsTable,
    merchantOwnershipTransfersTable,
    merchantsTable,
} from "../../domain/merchant/db/schema";
import type { MerchantRepository } from "../../domain/merchant/repositories/MerchantRepository";
import { pushTokensTable } from "../../domain/notifications/db/schema";
import {
    purchaseClaimsTable,
    purchasesTable,
} from "../../domain/purchases/db/schema";
import { referralCodesTable } from "../../domain/referral-code/db/schema";
import {
    assetLogsTable,
    interactionLogsTable,
} from "../../domain/rewards/db/schema";
import type { InteractionLogRepository } from "../../domain/rewards/repositories/InteractionLogRepository";
import {
    emptyPersonLinks,
    type PersonLinks,
    type PostHogPersonLinker,
    planMergePersonLinks,
} from "./PostHogPersonLinker";
import {
    findUnreferredPurchases,
    requeueReferredPurchases,
} from "./purchaseRequeue";

type MergeResult = {
    movedNodes: number;
    migratedPurchases: number;
    migratedPurchaseClaims: number;
    migratedInteractionLogs: number;
    migratedAssetLogs: number;
    // Purchases evaluated without a referrer that the merged group now has.
    requeuedPurchaseInteractions: number;
    // Plan checkouts handed back to the reward cron so every plan of the
    // anchor is synced against the merged cycles.
    reopenedPlanCheckouts: number;
    // Affiliate-attribution counters. Identity-keyed, so they always run.
    // `deletedConflictingAffiliateAttributions` counts loser rows dropped
    // because the anchor already holds a stable token for the same
    // (provider, merchant) — the anchor's token remains authoritative.
    migratedAffiliateAttributions: number;
    deletedConflictingAffiliateAttributions: number;
    // Identity-keyed, one row per group: `deletedConflictingInstagramLinks`
    // counts the rows that lost to the survivor (see `pickSurvivingLink`).
    migratedInstagramLinks: number;
    deletedConflictingInstagramLinks: number;
    migratedInstagramDeclarations: number;
    deletedInstagramDeclarations: number;
    deletedInstagramLinkCodes: number;
    migratedReferralLinksReferrer: number;
    migratedReferralLinksReferee: number;
    softDeletedConflictingReferralLinks: number;
    // Rows whose referrer and referee both belonged to the merge set before
    // the referrer/referee updates were applied. Left alone, they would have
    // become `(anchor, anchor)` self-loops (see softDeleteSelfLoopCandidatesInTrx).
    softDeletedSelfLoopReferralLinks: number;
    // Push-token migration counters. `push_tokens` is wallet-keyed; the
    // numbers stay zero when neither side has any wallet identity node.
    movedPushTokens: number;
    deletedPushTokens: number;
    // Referral-code counters. Identity-keyed so they always run.
    revokedConflictingReferralCodes: number;
    migratedReferralCodes: number;
    // Merchant-role migration counters. All wallet-keyed; stay zero when
    // neither side has any wallet identity node.
    migratedMerchantOwnerships: number;
    migratedMerchantAdminships: number;
    deletedLoserMerchantAdminships: number;
    deletedMerchantOwnershipTransfers: number;
    // Merchant ids whose `owner_wallet`, `merchant_admins`, or pending
    // transfers were touched — surfaced so the caller can evict the matching
    // `MerchantRepository` caches after the outer transaction commits.
    affectedMerchantIds: string[];
    // Group ids that were successfully merged into the anchor.
    mergedGroupIds: string[];
    // Groups that the losers had previously absorbed — those ids are now
    // transitively owned by the anchor.
    previouslyMergedGroupIds: string[];
    // Sent post-commit, like the cache clears (see `sendPersonLinks`).
    personLinks: PersonLinks;
};

export class IdentityMergeService {
    constructor(
        private readonly referralLinkRepository: ReferralLinkRepository,
        private readonly identityRepository: IdentityRepository,
        private readonly merchantRepository: MerchantRepository,
        private readonly postHogPersonLinker: PostHogPersonLinker,
        private readonly interactionLogRepository: InteractionLogRepository
    ) {}

    /**
     * Expose the referral chain cache clear to callers that own an outer
     * transaction boundary. When `mergeGroups` runs inside a caller-supplied
     * `tx` it deliberately skips the auto-clear (would run before the outer
     * commit and let a racing reader cache pre-commit chain state); the
     * caller must invoke this after their `await db.transaction(...)`
     * resolves.
     */
    public clearReferralChainCache(): void {
        this.referralLinkRepository.clearChainCache();
    }

    /**
     * Drop `MerchantRepository` caches for every merchant id touched by the
     * merge. Same outer-tx contract as `clearReferralChainCache`: the auto
     * branch in `mergeGroups` calls this for callers, the explicit-tx branch
     * defers it so the caller can fire it post-commit.
     */
    public invalidateMerchantCaches(merchantIds: string[]): void {
        for (const id of merchantIds) {
            this.merchantRepository.invalidateCachesById(id);
        }
    }

    /** Same outer-tx contract as `clearReferralChainCache`. */
    public sendPersonLinks(personLinks: PersonLinks): void {
        this.postHogPersonLinker.send(personLinks);
    }

    /**
     * Merge one-or-many `mergingGroupIds` into `anchorGroupId`. Every
     * identity-keyed table is rewritten in a single PG transaction; the
     * wallet-keyed `push_tokens` rows are migrated too when both sides
     * have wallet identity nodes.
     *
     * No-op when `mergingGroupIds` is empty.
     *
     * Pass `tx` to run inside an enclosing transaction (e.g. fused with a
     * wallet-binding repoint during the merge flow). Without `tx` a new
     * transaction is opened internally.
     */
    async mergeGroups(params: {
        anchorGroupId: string;
        mergingGroupIds: string[];
        tx?: PgTx;
    }): Promise<MergeResult> {
        const { anchorGroupId, mergingGroupIds, tx } = params;

        if (mergingGroupIds.length === 0) {
            return emptyMergeResult();
        }

        const result = tx
            ? await this.runMergeInTrx(tx, anchorGroupId, mergingGroupIds)
            : await db.transaction((trx) =>
                  this.runMergeInTrx(trx, anchorGroupId, mergingGroupIds)
              );

        // Only clear the chain cache when we opened the transaction
        // ourselves — by this point the tx has committed and concurrent
        // readers will repopulate from durable state. When `tx` is
        // supplied by an outer caller, the caller owns the cache clear:
        // doing it here would run before their commit and let a racing
        // reader cache the pre-commit chain state for the TTL window.
        if (!tx) {
            this.referralLinkRepository.clearChainCache();
            this.invalidateMerchantCaches(result.affectedMerchantIds);
            this.sendPersonLinks(result.personLinks);
            if (result.reopenedPlanCheckouts > 0) {
                eventEmitter.emit("newInteraction");
            }
        }

        return result;
    }

    private async runMergeInTrx(
        trx: PgTx,
        anchorGroupId: string,
        mergingGroupIds: string[]
    ): Promise<MergeResult> {
        const allGroupIds = [anchorGroupId, ...mergingGroupIds];
        const lockedGroups = await trx
            .select()
            .from(identityGroupsTable)
            .where(inArray(identityGroupsTable.id, allGroupIds))
            .for("update");

        const mergingGroups = lockedGroups.filter((g) =>
            mergingGroupIds.includes(g.id)
        );

        const previouslyMergedGroupIds = mergingGroups.flatMap((g) =>
            ((g.mergedGroups as MergedGroup[] | null) ?? []).map(
                (mg) => mg.groupId
            )
        );

        // Resolve wallet and fingerprint nodes BEFORE the bulk node move so
        // we still know which came from which side. Wallets feed the
        // `push_tokens` migration, which is keyed by `wallet` and has
        // no `identity_group_id` column; both feed the PostHog person links.
        const linkedNodes = await trx
            .select({
                groupId: identityNodesTable.groupId,
                identityType: identityNodesTable.identityType,
                identityValue: identityNodesTable.identityValue,
            })
            .from(identityNodesTable)
            .where(
                and(
                    inArray(identityNodesTable.groupId, allGroupIds),
                    inArray(identityNodesTable.identityType, [
                        "wallet",
                        "anonymous_fingerprint",
                    ]),
                    // Skip wallets already soft-unlinked by a prior
                    // merge — their push_tokens are already migrated and
                    // they're no longer the canonical destination.
                    isNull(identityNodesTable.unlinkedAt)
                )
            );
        const walletNodes = linkedNodes.filter(
            (n) => n.identityType === "wallet"
        );
        const personLinks = planMergePersonLinks({
            anchorGroupId,
            groupIds: allGroupIds,
            walletGroupIds: new Set(walletNodes.map((n) => n.groupId)),
            fingerprints: linkedNodes
                .filter((n) => n.identityType === "anonymous_fingerprint")
                .map((n) => ({
                    groupId: n.groupId,
                    clientId: n.identityValue,
                })),
        });
        const unreferredPurchaseIds = await findUnreferredPurchases(
            trx,
            allGroupIds,
            new Date()
        );

        const anchorWallets = walletNodes
            .filter((n) => n.groupId === anchorGroupId)
            .map((n) => n.identityValue as Address);
        const loserWallets = walletNodes
            .filter((n) => n.groupId !== anchorGroupId)
            .map((n) => n.identityValue as Address);

        const movedNodesResult = await trx
            .update(identityNodesTable)
            .set({ groupId: anchorGroupId })
            .where(inArray(identityNodesTable.groupId, mergingGroupIds))
            .returning({ id: identityNodesTable.id });

        // Soft-unlink the loser wallet identity nodes so
        // `getWalletForGroup` deterministically resolves to the
        // winner's wallet. We keep the rows in place (`groupId` now
        // points at the anchor) so `findGroupByIdentity` on the loser
        // wallet still resolves to the merged group — preventing stray
        // references from accidentally re-orphaning the address.
        if (loserWallets.length > 0) {
            await trx
                .update(identityNodesTable)
                .set({ unlinkedAt: new Date() })
                .where(
                    and(
                        eq(identityNodesTable.groupId, anchorGroupId),
                        eq(identityNodesTable.identityType, "wallet"),
                        inArray(identityNodesTable.identityValue, loserWallets)
                    )
                );
        }

        // Moving nodes can leave the anchor with one linked email per merged
        // group; collapse back to a single active email (verified, then most
        // recent) so the single-active-email invariant holds post-merge.
        await this.identityRepository.reconcileGroupEmails(anchorGroupId, trx);

        const migratedPurchasesResult = await trx
            .update(purchasesTable)
            .set({ identityGroupId: anchorGroupId, updatedAt: new Date() })
            .where(inArray(purchasesTable.identityGroupId, mergingGroupIds))
            .returning({ id: purchasesTable.id });

        const migratedInteractionLogsResult = await trx
            .update(interactionLogsTable)
            .set({ identityGroupId: anchorGroupId })
            .where(
                inArray(interactionLogsTable.identityGroupId, mergingGroupIds)
            )
            .returning({ id: interactionLogsTable.id });

        const migratedAssetLogsResult = await trx
            .update(assetLogsTable)
            .set({ identityGroupId: anchorGroupId })
            .where(inArray(assetLogsTable.identityGroupId, mergingGroupIds))
            .returning({ id: assetLogsTable.id });

        // The loser's cycles now count for the anchor's plans, and the loser's
        // plans for the anchor's cycles: a sync that ran before this commit
        // saw only half of them.
        const reopenedPlanCheckouts =
            migratedInteractionLogsResult.length > 0
                ? await this.interactionLogRepository.reopenPlanCheckouts(
                      anchorGroupId,
                      trx
                  )
                : 0;

        // Self-loop guard: any referral_links row where BOTH endpoints
        // are in the merge set would collapse to `(anchor, anchor)` once
        // the bulk referrer/referee updates run — violating the
        // `referral_links_no_self_loop_check` CHECK constraint and
        // breaking chain walkers / reward distribution. Active rows are
        // soft-deleted with `end_reason='merged'` (audit preserved);
        // already-soft-deleted rows are skipped because the bulk updates
        // below also filter `removed_at IS NULL`, so they keep their
        // original endpoints and pose no CHECK risk. Must run BEFORE the
        // referrer/referee updates.
        const softDeletedSelfLoops =
            await this.softDeleteSelfLoopCandidatesInTrx(trx, allGroupIds);

        const migratedReferrerResult = await trx
            .update(referralLinksTable)
            .set({ referrerIdentityGroupId: anchorGroupId })
            .where(
                and(
                    inArray(
                        referralLinksTable.referrerIdentityGroupId,
                        mergingGroupIds
                    ),
                    // Only re-anchor active rows. Soft-deleted rows are
                    // immutable history — they keep their original
                    // referrer pointer (now referencing a deleted group)
                    // for audit, and are invisible to all live readers.
                    isNull(referralLinksTable.removedAt)
                )
            )
            .returning({ id: referralLinksTable.id });

        let softDeletedConflicts = 0;
        for (const mergingGroupId of mergingGroupIds) {
            softDeletedConflicts +=
                await this.softDeleteConflictingRefereeLinksInTrx(
                    trx,
                    anchorGroupId,
                    mergingGroupId
                );
        }

        const migratedRefereeResult = await trx
            .update(referralLinksTable)
            .set({ refereeIdentityGroupId: anchorGroupId })
            .where(
                and(
                    inArray(
                        referralLinksTable.refereeIdentityGroupId,
                        mergingGroupIds
                    ),
                    // Same rationale as the referrer update.
                    isNull(referralLinksTable.removedAt)
                )
            )
            .returning({ id: referralLinksTable.id });

        // After every link move and soft-delete: the anchor's links are final.
        const requeuedPurchaseInteractions = await requeueReferredPurchases(
            trx,
            unreferredPurchaseIds
        );

        const migratedPurchaseClaimsResult = await trx
            .update(purchaseClaimsTable)
            .set({ claimingIdentityGroupId: anchorGroupId })
            .where(
                inArray(
                    purchaseClaimsTable.claimingIdentityGroupId,
                    mergingGroupIds
                )
            )
            .returning({ id: purchaseClaimsTable.id });

        const referralCodeOps = await this.migrateReferralCodesInTrx(trx, {
            anchorGroupId,
            mergingGroupIds,
        });

        const pushTokenOps = await this.migratePushTokensInTrx(trx, {
            anchorWallets,
            loserWallets,
        });

        const merchantRoleOps = await this.migrateMerchantRolesInTrx(trx, {
            anchorWallets,
            loserWallets,
        });

        const affiliateAttributionOps =
            await this.migrateAffiliateAttributionsInTrx(trx, {
                anchorGroupId,
                mergingGroupIds,
            });

        // Before the links: a webhook mid-certification holds its code row, so the two serialize.
        const deletedInstagramLinkCodes =
            await this.clearInstagramLinkCodesInTrx(trx, mergingGroupIds);
        const instagramLinkOps = await this.migrateInstagramLinksInTrx(trx, {
            anchorGroupId,
            mergingGroupIds,
        });
        const instagramDeclarationOps =
            await this.migrateInstagramPendingLinksInTrx(trx, {
                anchorGroupId,
                mergingGroupIds,
                certified: instagramLinkOps.survived,
            });

        await this.updateAnchorMergedGroupsInTrx(
            trx,
            anchorGroupId,
            mergingGroups
        );

        await trx
            .delete(identityGroupsTable)
            .where(inArray(identityGroupsTable.id, mergingGroupIds));

        const result: MergeResult = {
            movedNodes: movedNodesResult.length,
            migratedPurchases: migratedPurchasesResult.length,
            migratedPurchaseClaims: migratedPurchaseClaimsResult.length,
            migratedInteractionLogs: migratedInteractionLogsResult.length,
            migratedAssetLogs: migratedAssetLogsResult.length,
            requeuedPurchaseInteractions,
            reopenedPlanCheckouts,
            migratedReferralLinksReferrer: migratedReferrerResult.length,
            migratedReferralLinksReferee: migratedRefereeResult.length,
            softDeletedConflictingReferralLinks: softDeletedConflicts,
            softDeletedSelfLoopReferralLinks: softDeletedSelfLoops,
            movedPushTokens: pushTokenOps.movedPushTokens,
            deletedPushTokens: pushTokenOps.deletedPushTokens,
            revokedConflictingReferralCodes:
                referralCodeOps.revokedConflictingReferralCodes,
            migratedReferralCodes: referralCodeOps.migratedReferralCodes,
            migratedMerchantOwnerships:
                merchantRoleOps.migratedMerchantOwnerships,
            migratedMerchantAdminships:
                merchantRoleOps.migratedMerchantAdminships,
            deletedLoserMerchantAdminships:
                merchantRoleOps.deletedLoserMerchantAdminships,
            deletedMerchantOwnershipTransfers:
                merchantRoleOps.deletedMerchantOwnershipTransfers,
            affectedMerchantIds: merchantRoleOps.affectedMerchantIds,
            migratedAffiliateAttributions:
                affiliateAttributionOps.migratedAffiliateAttributions,
            deletedConflictingAffiliateAttributions:
                affiliateAttributionOps.deletedConflictingAffiliateAttributions,
            migratedInstagramLinks: instagramLinkOps.migratedInstagramLinks,
            deletedConflictingInstagramLinks:
                instagramLinkOps.deletedConflictingInstagramLinks,
            ...instagramDeclarationOps,
            deletedInstagramLinkCodes,
            mergedGroupIds: mergingGroupIds,
            previouslyMergedGroupIds,
            personLinks,
        };

        const { personLinks: _, ...counters } = result;
        log.info(
            { anchorGroupId, mergingGroupIds, ...counters },
            "Batch merged identity groups"
        );

        return result;
    }

    private async updateAnchorMergedGroupsInTrx(
        trx: PgTx,
        anchorGroupId: string,
        mergingGroups: (typeof identityGroupsTable.$inferSelect)[]
    ): Promise<void> {
        const anchorGroup = await trx.query.identityGroupsTable.findFirst({
            where: eq(identityGroupsTable.id, anchorGroupId),
        });

        const existingMergedGroups: MergedGroup[] =
            (anchorGroup?.mergedGroups as MergedGroup[] | null) ?? [];

        const inheritedMergedGroups: MergedGroup[] = mergingGroups.flatMap(
            (g) => (g.mergedGroups as MergedGroup[] | null) ?? []
        );

        const newMergedGroups: MergedGroup[] = mergingGroups.map((g) => ({
            groupId: g.id,
            mergedAt: new Date().toISOString(),
        }));

        const updatedMergedGroups = [
            ...existingMergedGroups,
            ...inheritedMergedGroups,
            ...newMergedGroups,
        ];

        await trx
            .update(identityGroupsTable)
            .set({ mergedGroups: updatedMergedGroups, updatedAt: new Date() })
            .where(eq(identityGroupsTable.id, anchorGroupId));
    }

    /**
     * Wallet-driven entry point. Resolves the identity groups owning the
     * winner / loser wallets, then delegates to `mergeGroups` with both
     * wallets attached so the wallet-keyed ops run inside the same
     * transaction.
     *
     * Idempotent: if both wallets already resolve to the same group (a
     * retry, or a concurrent merge that already absorbed the loser), the
     * call returns a no-op success without entering a transaction.
     *
     * Pass `tx` to run inside an enclosing transaction (e.g. the wallet
     * merge orchestrator fuses this call with a binding repoint so both
     * commit atomically).
     */
    async mergeGroupsByWallet(params: {
        winnerWallet: Address;
        loserWallet: Address;
        tx?: PgTx;
    }): Promise<MergeResult> {
        const { winnerWallet, loserWallet, tx } = params;

        const [winnerGroup, loserGroup] = await Promise.all([
            this.identityRepository.findGroupByIdentity({
                type: "wallet",
                value: winnerWallet,
            }),
            this.identityRepository.findGroupByIdentity({
                type: "wallet",
                value: loserWallet,
            }),
        ]);

        if (!winnerGroup) {
            throw new Error(
                `mergeGroupsByWallet: no identity group for winner wallet ${winnerWallet}`
            );
        }
        if (!loserGroup) {
            throw new Error(
                `mergeGroupsByWallet: no identity group for loser wallet ${loserWallet}`
            );
        }

        if (winnerGroup.id === loserGroup.id) {
            log.info(
                {
                    winnerWallet,
                    loserWallet,
                    groupId: winnerGroup.id,
                },
                "Wallets already share an identity group; skipping merge"
            );
            return emptyMergeResult();
        }

        return this.mergeGroups({
            anchorGroupId: winnerGroup.id,
            mergingGroupIds: [loserGroup.id],
            tx,
        });
    }

    /**
     * Migrate `push_tokens` rows from loser wallets onto the anchor's
     * primary wallet. `push_tokens` keys by `wallet` (no identity_group_id
     * column), so identity merges can only consolidate the rows by
     * rewriting the `wallet` value.
     *
     * No-op when either side has zero wallet identity nodes (e.g. an
     * anonymous-only merge — nothing keyed by either side anyway).
     *
     * `asset_logs.recipient_wallet` is intentionally NOT touched here:
     * rewards are filtered by `identity_group_id` everywhere in the API,
     * and `recipient_wallet` is the immutable on-chain destination of the
     * original payout — rewriting it would lose audit history.
     */
    private async migratePushTokensInTrx(
        trx: PgTx,
        params: {
            anchorWallets: Address[];
            loserWallets: Address[];
        }
    ): Promise<{
        movedPushTokens: number;
        deletedPushTokens: number;
    }> {
        const { anchorWallets, loserWallets } = params;
        if (loserWallets.length === 0 || anchorWallets.length === 0) {
            return { movedPushTokens: 0, deletedPushTokens: 0 };
        }

        // First anchor wallet is the deterministic destination. Groups
        // currently carry exactly one wallet, so this is unambiguous; once
        // multi-wallet groups land the policy may want revisiting.
        const primaryWallet = anchorWallets[0];

        // Snapshot loser rows then re-insert under the winner wallet via
        // the typed builder so `customHex.toDriver` fires on the `wallet`
        // column. Raw-SQL `${primaryWallet}` interpolation would ship a
        // `0x…` text parameter to a `bytea` column and fail with a type
        // mismatch — Drizzle only applies the bytea adapter for column-
        // aware paths (eq / inArray / typed values).
        const loserRows = await trx
            .select({
                type: pushTokensTable.type,
                endpoint: pushTokensTable.endpoint,
                keyP256dh: pushTokensTable.keyP256dh,
                keyAuth: pushTokensTable.keyAuth,
                locale: pushTokensTable.locale,
                expireAt: pushTokensTable.expireAt,
                createdAt: pushTokensTable.createdAt,
            })
            .from(pushTokensTable)
            .where(inArray(pushTokensTable.wallet, loserWallets));

        const inserted =
            loserRows.length > 0
                ? await trx
                      .insert(pushTokensTable)
                      .values(
                          loserRows.map((r) => ({
                              wallet: primaryWallet,
                              type: r.type,
                              endpoint: r.endpoint,
                              keyP256dh: r.keyP256dh,
                              keyAuth: r.keyAuth,
                              locale: r.locale,
                              expireAt: r.expireAt,
                              createdAt: r.createdAt,
                          }))
                      )
                      .onConflictDoNothing()
                      .returning({ id: pushTokensTable.id })
                : [];

        const deleted = await trx
            .delete(pushTokensTable)
            .where(inArray(pushTokensTable.wallet, loserWallets))
            .returning({ id: pushTokensTable.id });

        return {
            movedPushTokens: inserted.length,
            deletedPushTokens: deleted.length,
        };
    }

    /**
     * Migrate business-role rows (`merchants.owner_wallet`, `merchant_admins`,
     * pending `merchant_ownership_transfers`) from the loser wallets onto the
     * winner. Critical for the merge winner-selection guarantee: a loser
     * wallet that retains owner/admin rows post-merge would silently keep
     * dashboard access while the winner — now the canonical wallet of the
     * surviving identity — has none.
     *
     * Wallet-keyed (`merchants` / `merchant_admins` / `merchant_ownership_
     * transfers` carry no `identity_group_id` column), so this is a no-op
     * when either side lacks a wallet identity node, mirroring the
     * push-token migration shape.
     *
     * The unique `(merchant_id, wallet)` on `merchant_admins` makes a naive
     * UPDATE unsafe (winner already admin on the same merchant ⇒ conflict);
     * we instead INSERT the winner row with ON CONFLICT DO NOTHING, then
     * DELETE the loser rows.
     *
     * Pending ownership transfers referencing the loser are deleted rather
     * than re-pointed — the merge has invalidated the original consent and
     * the surviving owner (winner) can re-initiate if still desired. Avoids
     * a thorny edge case where rewriting both `from_wallet` and `to_wallet`
     * could produce a self-transfer.
     */
    private async migrateMerchantRolesInTrx(
        trx: PgTx,
        params: {
            anchorWallets: Address[];
            loserWallets: Address[];
        }
    ): Promise<{
        migratedMerchantOwnerships: number;
        migratedMerchantAdminships: number;
        deletedLoserMerchantAdminships: number;
        deletedMerchantOwnershipTransfers: number;
        affectedMerchantIds: string[];
    }> {
        const { anchorWallets, loserWallets } = params;
        if (loserWallets.length === 0 || anchorWallets.length === 0) {
            return {
                migratedMerchantOwnerships: 0,
                migratedMerchantAdminships: 0,
                deletedLoserMerchantAdminships: 0,
                deletedMerchantOwnershipTransfers: 0,
                affectedMerchantIds: [],
            };
        }

        // First anchor wallet is the deterministic destination, mirroring
        // the push-token migration choice above.
        const primaryWallet = anchorWallets[0];

        // Snapshot every loser admin row (with its history) BEFORE the
        // INSERT/DELETE mutation pair. Used twice: to seed the winner-side
        // INSERT (preserving `addedBy` / `addedAt` audit) and to compute
        // `affectedMerchantIds` for cache invalidation — the conflict
        // branch (winner already admin) leaves no insertedAdmins row but
        // still needs cache eviction because the DELETE drops the loser row.
        const loserAdminRows = await trx
            .select({
                merchantId: merchantAdminsTable.merchantId,
                addedBy: merchantAdminsTable.addedBy,
                addedAt: merchantAdminsTable.addedAt,
            })
            .from(merchantAdminsTable)
            .where(inArray(merchantAdminsTable.wallet, loserWallets));
        const loserAdminMerchantIds = loserAdminRows.map((r) => r.merchantId);

        const ownerUpdates = await trx
            .update(merchantsTable)
            .set({ ownerWallet: primaryWallet, updatedAt: new Date() })
            .where(inArray(merchantsTable.ownerWallet, loserWallets))
            .returning({ id: merchantsTable.id });

        // Typed insert (not raw SQL) so `customHex.toDriver` fires on the
        // `wallet` / `addedBy` columns. Raw-SQL interpolation of an
        // Address would send the `0x…` string to a `bytea` column and
        // fail with a type mismatch — Drizzle only applies the bytea
        // adapter for column-aware paths (eq / inArray / typed values).
        const insertedAdmins =
            loserAdminRows.length > 0
                ? await trx
                      .insert(merchantAdminsTable)
                      .values(
                          loserAdminRows.map((r) => ({
                              merchantId: r.merchantId,
                              wallet: primaryWallet,
                              addedBy: r.addedBy,
                              addedAt: r.addedAt,
                          }))
                      )
                      .onConflictDoNothing()
                      .returning({ id: merchantAdminsTable.id })
                : [];

        const deletedAdmins = await trx
            .delete(merchantAdminsTable)
            .where(inArray(merchantAdminsTable.wallet, loserWallets))
            .returning({ id: merchantAdminsTable.id });

        const deletedTransfers = await trx
            .delete(merchantOwnershipTransfersTable)
            .where(
                or(
                    inArray(
                        merchantOwnershipTransfersTable.fromWallet,
                        loserWallets
                    ),
                    inArray(
                        merchantOwnershipTransfersTable.toWallet,
                        loserWallets
                    )
                )
            )
            .returning({ id: merchantOwnershipTransfersTable.id });

        return {
            migratedMerchantOwnerships: ownerUpdates.length,
            migratedMerchantAdminships: insertedAdmins.length,
            deletedLoserMerchantAdminships: deletedAdmins.length,
            deletedMerchantOwnershipTransfers: deletedTransfers.length,
            affectedMerchantIds: [
                ...new Set([
                    ...ownerUpdates.map((m) => m.id),
                    ...loserAdminMerchantIds,
                ]),
            ],
        };
    }

    /**
     * Migrate `referral_codes` from one-or-many loser groups onto the
     * anchor group. Identity-keyed (uses `owner_identity_group_id`), so it
     * runs for every identity merge — wallet-aware or not.
     *
     * The partial unique `(owner_identity_group_id) WHERE revoked_at IS
     * NULL` requires at most one active code per anchor post-merge. We
     * pre-resolve which active codes survive before the bulk re-own:
     *  - If anchor already has an active code, revoke every loser-side
     *    active code first.
     *  - Otherwise keep the oldest loser-side active code (deterministic
     *    survivor across the batch) and revoke the rest.
     *
     * Historic (already-revoked) loser codes always migrate — they keep
     * the audit trail of who owned which code over time.
     */
    private async migrateReferralCodesInTrx(
        trx: PgTx,
        {
            anchorGroupId,
            mergingGroupIds,
        }: {
            anchorGroupId: string;
            mergingGroupIds: string[];
        }
    ): Promise<{
        revokedConflictingReferralCodes: number;
        migratedReferralCodes: number;
    }> {
        if (mergingGroupIds.length === 0) {
            return {
                revokedConflictingReferralCodes: 0,
                migratedReferralCodes: 0,
            };
        }

        const [winnerActive] = await trx
            .select({ id: referralCodesTable.id })
            .from(referralCodesTable)
            .where(
                and(
                    eq(referralCodesTable.ownerIdentityGroupId, anchorGroupId),
                    isNull(referralCodesTable.revokedAt)
                )
            )
            .limit(1);

        // Loser-side actives, oldest first — used to pick the deterministic
        // survivor when anchor has no active code of its own.
        const loserActives = await trx
            .select({ id: referralCodesTable.id })
            .from(referralCodesTable)
            .where(
                and(
                    inArray(
                        referralCodesTable.ownerIdentityGroupId,
                        mergingGroupIds
                    ),
                    isNull(referralCodesTable.revokedAt)
                )
            )
            .orderBy(referralCodesTable.createdAt);

        const idsToRevoke = winnerActive
            ? loserActives.map((c) => c.id)
            : loserActives.slice(1).map((c) => c.id);

        let revokedConflictingReferralCodes = 0;
        if (idsToRevoke.length > 0) {
            const revoked = await trx
                .update(referralCodesTable)
                .set({ revokedAt: new Date() })
                .where(inArray(referralCodesTable.id, idsToRevoke))
                .returning({ id: referralCodesTable.id });
            revokedConflictingReferralCodes = revoked.length;
        }

        const migrated = await trx
            .update(referralCodesTable)
            .set({ ownerIdentityGroupId: anchorGroupId })
            .where(
                inArray(
                    referralCodesTable.ownerIdentityGroupId,
                    mergingGroupIds
                )
            )
            .returning({ id: referralCodesTable.id });

        return {
            revokedConflictingReferralCodes,
            migratedReferralCodes: migrated.length,
        };
    }

    /**
     * Re-point the one surviving `instagram_links` row onto the anchor and drop
     * the rest, deleting first so the unique `identity_group_id` and `igsid`
     * indexes never see two rows. Runs while the loser groups still exist.
     */
    private async migrateInstagramLinksInTrx(
        trx: PgTx,
        {
            anchorGroupId,
            mergingGroupIds,
        }: {
            anchorGroupId: string;
            mergingGroupIds: string[];
        }
    ): Promise<{
        migratedInstagramLinks: number;
        deletedConflictingInstagramLinks: number;
        survived: boolean;
    }> {
        const links = await trx
            .select()
            .from(instagramLinksTable)
            .where(
                inArray(instagramLinksTable.identityGroupId, [
                    anchorGroupId,
                    ...mergingGroupIds,
                ])
            );
        const survivor = pickSurvivingLink(links, anchorGroupId);
        if (!survivor) {
            return {
                migratedInstagramLinks: 0,
                deletedConflictingInstagramLinks: 0,
                survived: false,
            };
        }

        const beaten = links
            .filter((link) => link.id !== survivor.id)
            .map((link) => link.id);
        if (beaten.length > 0) {
            await trx
                .delete(instagramLinksTable)
                .where(inArray(instagramLinksTable.id, beaten));
        }
        const needsMove = survivor.identityGroupId !== anchorGroupId;
        if (needsMove) {
            await trx
                .update(instagramLinksTable)
                .set({ identityGroupId: anchorGroupId })
                .where(eq(instagramLinksTable.id, survivor.id));
        }

        return {
            migratedInstagramLinks: needsMove ? 1 : 0,
            deletedConflictingInstagramLinks: beaten.length,
            survived: true,
        };
    }

    /** Loser groups' link codes go: a DM carrying one would link a deleted group. */
    private async clearInstagramLinkCodesInTrx(
        trx: PgTx,
        mergingGroupIds: string[]
    ): Promise<number> {
        const pending = instagramPendingLinksTable;
        const cleared = await trx
            .update(pending)
            .set({ code: null })
            .where(
                and(
                    inArray(pending.identityGroupId, mergingGroupIds),
                    isNotNull(pending.code)
                )
            )
            .returning({ id: pending.id });
        return cleared.length;
    }

    /**
     * Keeps one declaration on the anchor, none when a certified link survived.
     * Loser rows go; the anchor's keeps its code unless the anchor is now certified.
     */
    private async migrateInstagramPendingLinksInTrx(
        trx: PgTx,
        {
            anchorGroupId,
            mergingGroupIds,
            certified,
        }: {
            anchorGroupId: string;
            mergingGroupIds: string[];
            certified: boolean;
        }
    ): Promise<{
        migratedInstagramDeclarations: number;
        deletedInstagramDeclarations: number;
    }> {
        const pending = instagramPendingLinksTable;
        const rows = await trx
            .select()
            .from(pending)
            .where(
                inArray(pending.identityGroupId, [
                    anchorGroupId,
                    ...mergingGroupIds,
                ])
            );
        const declarations = rows.flatMap((row) => toDeclarationRow(row) ?? []);
        const survivor = certified
            ? null
            : pickSurvivingDeclaration(declarations, anchorGroupId);
        const dropped = rows
            .filter((row) => certified || row.identityGroupId !== anchorGroupId)
            .map((row) => row.id);
        if (dropped.length > 0) {
            await trx.delete(pending).where(inArray(pending.id, dropped));
        }
        const needsMove =
            survivor !== null && survivor.identityGroupId !== anchorGroupId;
        if (needsMove) {
            const declared = {
                username: survivor.username,
                declaredAt: survivor.declaredAt,
            };
            await trx
                .insert(pending)
                .values({ identityGroupId: anchorGroupId, ...declared })
                .onConflictDoUpdate({
                    target: pending.identityGroupId,
                    set: declared,
                });
        }

        return {
            migratedInstagramDeclarations: needsMove ? 1 : 0,
            deletedInstagramDeclarations: declarations.filter(
                (declaration) => declaration.id !== survivor?.id
            ).length,
        };
    }

    /**
     * Migrate `affiliate_attribution` rows from one-or-many loser groups
     * onto the anchor group. Identity-keyed (`identity_group_id`), so it
     * runs for every identity merge.
     *
     * The unique `(provider, identity_group_id, merchant_id)` index means a
     * loser row collides post-merge exactly when the anchor already holds a
     * row for the same `(provider, merchant_id)` — the anchor already has a
     * stable token for that brand, so the loser row is redundant and is
     * deleted rather than migrated (a naive UPDATE would violate the unique
     * index). Remaining loser rows are re-pointed to the anchor.
     *
     * Must run BEFORE the loser `identity_groups` rows are deleted —
     * otherwise these rows are orphaned and a duplicate token can later be
     * minted for the same user+brand.
     */
    private async migrateAffiliateAttributionsInTrx(
        trx: PgTx,
        {
            anchorGroupId,
            mergingGroupIds,
        }: {
            anchorGroupId: string;
            mergingGroupIds: string[];
        }
    ): Promise<{
        migratedAffiliateAttributions: number;
        deletedConflictingAffiliateAttributions: number;
    }> {
        const anchorAttributions = await trx
            .select({
                provider: affiliateAttributionTable.provider,
                merchantId: affiliateAttributionTable.merchantId,
            })
            .from(affiliateAttributionTable)
            .where(
                eq(affiliateAttributionTable.identityGroupId, anchorGroupId)
            );

        let deletedConflictingAffiliateAttributions = 0;
        if (anchorAttributions.length > 0) {
            const deletedResult = await trx
                .delete(affiliateAttributionTable)
                .where(
                    and(
                        inArray(
                            affiliateAttributionTable.identityGroupId,
                            mergingGroupIds
                        ),
                        // Tuple membership against anchor's existing
                        // (provider, merchant) pairs; mirrors the merchantId
                        // `IN (...)` raw-SQL pattern used above for
                        // referral_links.
                        sql`(${affiliateAttributionTable.provider}, ${affiliateAttributionTable.merchantId}) IN (${sql.join(
                            anchorAttributions.map(
                                (a) =>
                                    sql`(${a.provider}, ${a.merchantId}::uuid)`
                            ),
                            sql`, `
                        )})`
                    )
                )
                .returning({ token: affiliateAttributionTable.token });
            deletedConflictingAffiliateAttributions = deletedResult.length;
        }

        const migratedResult = await trx
            .update(affiliateAttributionTable)
            .set({ identityGroupId: anchorGroupId })
            .where(
                inArray(
                    affiliateAttributionTable.identityGroupId,
                    mergingGroupIds
                )
            )
            .returning({ token: affiliateAttributionTable.token });

        return {
            migratedAffiliateAttributions: migratedResult.length,
            deletedConflictingAffiliateAttributions,
        };
    }

    /**
     * Soft-delete the merging group's active referee links that would
     * conflict with anchor's active referee links once the bulk referee
     * update runs.
     *
     * Soft-delete (vs hard-delete) preserves the audit trail with
     * `end_reason='merged'`; the partial unique indexes on `referral_links`
     * already filter `removed_at IS NULL`, so the post-update state cleanly
     * satisfies them.
     *
     * Conflicts are looked up against ANCHOR's ACTIVE rows only — anchor's
     * own soft-deleted rows do not occupy a uniqueness slot under the new
     * partial uniques, so they should not trigger removal of merging's
     * active rows.
     */
    private async softDeleteConflictingRefereeLinksInTrx(
        trx: PgTx,
        anchorGroupId: string,
        mergingGroupId: string
    ): Promise<number> {
        const now = new Date();

        // Merchant-scoped conflicts: only ACTIVE anchor rows count.
        const anchorMerchantRefereeLinks = await trx
            .select({ merchantId: referralLinksTable.merchantId })
            .from(referralLinksTable)
            .where(
                and(
                    eq(
                        referralLinksTable.refereeIdentityGroupId,
                        anchorGroupId
                    ),
                    eq(referralLinksTable.scope, "merchant"),
                    isNull(referralLinksTable.removedAt)
                )
            );

        const anchorMerchantIds = anchorMerchantRefereeLinks
            .map((l) => l.merchantId)
            .filter((id): id is string => id !== null);

        let softDeleted = 0;

        if (anchorMerchantIds.length > 0) {
            const softDeletedMerchantResult = await trx
                .update(referralLinksTable)
                .set({ removedAt: now, endReason: "merged" })
                .where(
                    and(
                        eq(
                            referralLinksTable.refereeIdentityGroupId,
                            mergingGroupId
                        ),
                        eq(referralLinksTable.scope, "merchant"),
                        // Only mark active rows; idempotent if re-run.
                        isNull(referralLinksTable.removedAt),
                        // `inArray` rejects nullable columns in the current
                        // Drizzle version; raw-SQL snippet keeps the same
                        // semantics without losing the NOT NULL implication.
                        sql`${referralLinksTable.merchantId} IN (${sql.join(
                            anchorMerchantIds.map((id) => sql`${id}::uuid`),
                            sql`, `
                        )})`
                    )
                )
                .returning({ id: referralLinksTable.id });
            softDeleted += softDeletedMerchantResult.length;
        }

        // Cross-merchant conflict: only ACTIVE anchor rows count.
        const [anchorCrossMerchant] = await trx
            .select({ id: referralLinksTable.id })
            .from(referralLinksTable)
            .where(
                and(
                    eq(
                        referralLinksTable.refereeIdentityGroupId,
                        anchorGroupId
                    ),
                    eq(referralLinksTable.scope, "cross_merchant"),
                    isNull(referralLinksTable.removedAt)
                )
            )
            .limit(1);

        if (anchorCrossMerchant) {
            const softDeletedCrossResult = await trx
                .update(referralLinksTable)
                .set({ removedAt: now, endReason: "merged" })
                .where(
                    and(
                        eq(
                            referralLinksTable.refereeIdentityGroupId,
                            mergingGroupId
                        ),
                        eq(referralLinksTable.scope, "cross_merchant"),
                        isNull(referralLinksTable.removedAt)
                    )
                )
                .returning({ id: referralLinksTable.id });
            softDeleted += softDeletedCrossResult.length;
        }

        return softDeleted;
    }

    /**
     * Soft-delete referral_links rows that would collapse to a self-loop
     * (`referrer = referee`) once identity groups are merged.
     *
     * Covers two classes of rows:
     *  - `(anchor, merging)` / `(merging, anchor)` in either scope — the
     *    referrer/referee update steps would flip the orphan endpoint to
     *    `anchor`, producing `(anchor, anchor)`.
     *  - `(merging_i, merging_j)` when more than one group is merging at
     *    once — both endpoints become `anchor`.
     *
     * Only ACTIVE rows are touched. Soft-deleted rows in the same shape are
     * left alone: the bulk referrer/referee updates also filter
     * `removed_at IS NULL`, so they retain their original endpoints (no
     * CHECK violation, audit preserved).
     *
     * Must run BEFORE the referrer/referee migrations in the transaction.
     * Self-loops break chain-walker termination logic (path guard still
     * works but an extra hop is wasted) and, worse, would cause the reward
     * pipeline to credit users as their own referrer via
     * `findReferrerForReferee`.
     */
    private async softDeleteSelfLoopCandidatesInTrx(
        trx: PgTx,
        allGroupIds: string[]
    ): Promise<number> {
        const result = await trx
            .update(referralLinksTable)
            .set({ removedAt: new Date(), endReason: "merged" })
            .where(
                and(
                    inArray(
                        referralLinksTable.referrerIdentityGroupId,
                        allGroupIds
                    ),
                    inArray(
                        referralLinksTable.refereeIdentityGroupId,
                        allGroupIds
                    ),
                    isNull(referralLinksTable.removedAt)
                )
            )
            .returning({ id: referralLinksTable.id });
        return result.length;
    }
}

function emptyMergeResult(): MergeResult {
    return {
        movedNodes: 0,
        migratedPurchases: 0,
        migratedPurchaseClaims: 0,
        migratedInteractionLogs: 0,
        migratedAssetLogs: 0,
        requeuedPurchaseInteractions: 0,
        reopenedPlanCheckouts: 0,
        migratedAffiliateAttributions: 0,
        deletedConflictingAffiliateAttributions: 0,
        migratedInstagramLinks: 0,
        deletedConflictingInstagramLinks: 0,
        migratedInstagramDeclarations: 0,
        deletedInstagramDeclarations: 0,
        deletedInstagramLinkCodes: 0,
        migratedReferralLinksReferrer: 0,
        migratedReferralLinksReferee: 0,
        softDeletedConflictingReferralLinks: 0,
        softDeletedSelfLoopReferralLinks: 0,
        movedPushTokens: 0,
        deletedPushTokens: 0,
        revokedConflictingReferralCodes: 0,
        migratedReferralCodes: 0,
        migratedMerchantOwnerships: 0,
        migratedMerchantAdminships: 0,
        deletedLoserMerchantAdminships: 0,
        deletedMerchantOwnershipTransfers: 0,
        affectedMerchantIds: [],
        mergedGroupIds: [],
        previouslyMergedGroupIds: [],
        personLinks: emptyPersonLinks(),
    };
}
