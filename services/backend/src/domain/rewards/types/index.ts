import type { ExplorerConfig } from "@backend-domain/merchant/schemas";
import type { Address, Hex } from "viem";
import type {
    AssetLogRecipientType,
    AssetStatus,
    AssetType,
    CancellationReason,
    InteractionType,
    RecipientType,
} from "../schemas";

export { InteractionTypeSchema } from "../schemas";
export type {
    AssetLogRecipientType,
    AssetStatus,
    AssetType,
    CancellationReason,
    InteractionType,
    RecipientType,
};

/** Joined view for reward history. */
export type DetailedAssetLog = {
    id: string;
    amount: string;
    tokenAddress: Address | null;
    status: AssetStatus;
    recipientType: AssetLogRecipientType;
    createdAt: Date;
    settledAt: Date | null;
    availableAt: Date | null;
    /** Held and not released yet. */
    held: boolean;
    /** 1-based step of a subscription plan; null on any other reward. */
    planStep: number | null;
    campaignRuleId: string | null;
    interactionLogId: string | null;

    cancellationReason: CancellationReason | null;
    onchainTxHash: Hex | null;
    interactionType: InteractionType | null;
    interactionPayload: InteractionPayload | null;
    referralLinkId: string | null;
    identityGroupId: string;
    merchantId: string;
    merchantName: string;
    merchantDomain: string;
    merchantExplorerConfig: ExplorerConfig | null;
};

/**
 * Payload for referral arrival interaction.
 *
 * Discriminated on `referralRegistered`:
 *  - `true` → a new referral_links row was inserted; `referralLinkId` is
 *    guaranteed non-null and points to that row.
 *  - `false` → the referral was rejected (self-referral, cycle, duplicate,
 *    or no referrer resolvable); no link id is carried.
 */
export type ReferralArrivalPayload = {
    referrerWallet?: Address;
    referrerClientId?: string;
    referrerMerchantId?: string;
    referralTimestamp?: number;
} & (
    | { referralRegistered: true; referralLinkId: string }
    | { referralRegistered: false; referralLinkId: null }
);

/**
 * Payload for create referral link interaction (user shares their link).
 */
export type CreateReferralLinkPayload = {
    sharerWallet?: Address;
    merchantId: string;
    sharingTimestamp?: number;
    purchaseId?: string;
};

/**
 * What a purchase interaction knows about its subscription order. `pending`
 * waits on the provider; a resolved checkout or renewal is one billing cycle,
 * `counted` only when the merchant earned something on it.
 */
export type InteractionSubscription =
    | { state: "pending" }
    | {
          state: "resolved";
          kind: "checkout" | "renewal";
          cyclesCovered: number;
          merchandiseAmount: number;
          counted: boolean;
          providerSubscriptionIds: string[];
      };

/**
 * Payload for purchase interaction.
 */
export type PurchasePayload = {
    orderId: string;
    externalCustomerId: string;
    amount: number;
    currency: string;
    items: {
        productId?: string;
        name: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
        sku?: string;
    }[];
    purchaseId: string;
    subscription?: InteractionSubscription;
};

export type CustomPayload = {
    customType: string;
    data: Record<string, unknown>;
};

/** A new user redeemed a friend's code during onboarding. */
export type ReferralSignupPayload = {
    referralCodeId: string;
    referrerIdentityGroupId: string;
};

/** The user joined a Frak Game; its rule matches on `game.id` and `game.newcomer`. */
export type GameJoinPayload = {
    gameId: string;
    newcomer: boolean;
};

export type InteractionPayload =
    | ReferralArrivalPayload
    | CreateReferralLinkPayload
    | PurchasePayload
    | CustomPayload
    | ReferralSignupPayload
    | GameJoinPayload;

export type SettlementResult = {
    settledCount: number;
    failedCount: number;
    /**
     * Rewards skipped this run because their bank had insufficient
     * balance/allowance (moved to `bank_depleted`). Distinct from
     * `failedCount`, which is genuine on-chain push failures.
     */
    depletedCount?: number;
    txHashes: Hex[];
    banks: Set<Address>;
    /**
     * Ids of rewards whose on-chain push actually confirmed. Tracked
     * separately from `settledCount` so callers notify only truly-settled
     * rewards, never ones reverted to `pending` by a failed bank batch.
     */
    settledAssetLogIds: string[];
    errors: {
        assetLogId: string;
        error: string;
    }[];
};

export type CreateAssetLogParams = {
    identityGroupId: string;
    merchantId: string;
    /** `null` on a promotion boost: Frak pays it, no campaign budget moves. */
    campaignRuleId: string | null;
    promotionId?: string;
    assetType: AssetType;
    amount: number;
    tokenAddress?: Address;
    recipientType: AssetLogRecipientType;
    recipientWallet?: Address;
    referralLinkId?: string;
    interactionLogId: string;
    chainDepth?: number;
    /** Claim window in days, counted from the end of the lockup. */
    expirationDays?: number;
    /**
     * Number of seconds the reward stays locked before it becomes claimable.
     * `0` or `undefined` means no lockup. Stored as seconds so the unit lines
     * up with `BudgetConfigItem.durationInSeconds` and fits comfortably in int4.
     */
    lockupSeconds?: number;
    /** Create the reward held: it pays only once released. */
    held?: boolean;
    /** Step of a subscription plan this reward pays for. */
    planStep?: number;
};
