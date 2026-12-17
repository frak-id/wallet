import { t } from "@backend-utils";
import type { Static, TSchema } from "elysia";
import { StablecoinSchema } from "../../domain/billing/schemas";
import { CampaignStatusSchema } from "../../domain/campaign/schemas";
import {
    DrawDiscardSchema,
    DrawRejectionReasonSchema,
    DrawStatusSchema,
    GameStatusSchema,
    TicketBreakdownSchema,
} from "../../domain/game/schemas";
import { DRAW_CHECK_IDS } from "../../domain/game/verify";
import { InstagramLevelSchema } from "../../domain/instagram/schemas";
import { AssetStatusSchema } from "../../domain/rewards/schemas";

const Nullable = <T extends TSchema>(schema: T) => t.Union([schema, t.Null()]);

const PositiveAmount = t.Number({ exclusiveMinimum: 0 });
const UnlockDays = t.Optional(t.Integer({ minimum: 1, maximum: 365 }));

export const FrakRuleSummarySchema = t.Object({
    id: t.String(),
    name: t.String(),
    status: CampaignStatusSchema,
    rewards: t.Array(t.Object({ recipient: t.String(), amount: t.Number() })),
    budget: t.Object({ total: Nullable(t.Number()), used: t.Number() }),
    expiresAt: Nullable(t.Date()),
});
export type FrakRuleSummary = Static<typeof FrakRuleSummarySchema>;

export const FrakGameSetupSchema = t.Object({
    merchant: Nullable(
        t.Object({
            id: t.String(),
            name: t.String(),
            domain: t.String(),
            bankAddress: Nullable(t.String()),
        })
    ),
    signupRules: t.Array(FrakRuleSummarySchema),
});
export type FrakGameSetup = Static<typeof FrakGameSetupSchema>;

export const SeedFrakMerchantBodySchema = t.Object({
    domain: t.String({ minLength: 1 }),
    /** Wallet address or business account id; the acting admin when absent. */
    owner: t.Optional(t.String({ minLength: 1 })),
});

export const PublishSignupRuleBodySchema = t.Object({
    referrer: PositiveAmount,
    referee: PositiveAmount,
    budget: PositiveAmount,
    unlockDays: UnlockDays,
});
export type PublishSignupRuleInput = Static<typeof PublishSignupRuleBodySchema>;

export const GameAdminSchema = t.Object({
    id: t.String(),
    code: t.String(),
    status: GameStatusSchema,
    startsAt: t.Date(),
    endsAt: t.Date(),
    createdAt: t.Date(),
    prizeAmount: t.Number(),
    prizeDescription: Nullable(t.String()),
    sponsor: Nullable(
        t.Object({ id: t.String(), name: t.String(), domain: t.String() })
    ),
    rule: Nullable(FrakRuleSummarySchema),
    participants: t.Number(),
    announcedAt: Nullable(t.Date()),
    draw: Nullable(
        t.Object({
            status: DrawStatusSchema,
            totalTickets: t.Number(),
            frozenAt: t.Date(),
        })
    ),
});
export type GameAdmin = Static<typeof GameAdminSchema>;

export const AnnounceGameResponseSchema = t.Object({
    announcedAt: t.Date(),
    recipients: t.Number(),
});

export const GameAdminListSchema = t.Object({
    games: t.Array(GameAdminSchema),
});

export const CreateGameBodySchema = t.Object({
    /** A vanity code; a random one when absent. */
    code: t.Optional(t.String({ minLength: 1, maxLength: 16 })),
    reward: PositiveAmount,
    budget: PositiveAmount,
    startsAt: t.Date(),
    endsAt: t.Date(),
    /** In EUR, paid in EURe. */
    prizeAmount: PositiveAmount,
    prizeDescription: t.Optional(t.String({ maxLength: 500 })),
    sponsorMerchantId: t.Optional(t.String({ format: "uuid" })),
    unlockDays: UnlockDays,
});
export type CreateGameInput = Static<typeof CreateGameBodySchema>;

export const SetGameStatusBodySchema = t.Object({ status: GameStatusSchema });

const InstagramStateSchema = t.Object({
    level: InstagramLevelSchema,
    username: Nullable(t.String()),
    follows: Nullable(t.Boolean()),
});

export const GamePlayerSchema = t.Object({
    identityGroupId: t.String(),
    wallet: Nullable(t.String()),
    joinedAt: Nullable(t.Date()),
    tickets: TicketBreakdownSchema,
    totalTickets: t.Number(),
    /** Live: would keep their tickets if frozen now. Frozen: kept them. */
    eligible: t.Boolean(),
    drawTickets: Nullable(t.Number()),
    discarded: Nullable(DrawDiscardSchema),
    pid: Nullable(t.String()),
    instagram: InstagramStateSchema,
});
export type GamePlayer = Static<typeof GamePlayerSchema>;

export const GamePlayersSchema = t.Object({
    source: t.Union([t.Literal("live"), t.Literal("frozen")]),
    computedAt: t.Date(),
    players: t.Array(GamePlayerSchema),
});
export type GamePlayers = Static<typeof GamePlayersSchema>;

export const GamePlayersQuerySchema = t.Object({
    fresh: t.Optional(t.BooleanString()),
});

export const DrawCandidateSchema = t.Object({
    rank: t.Number(),
    pid: t.String(),
    identityGroupId: t.String(),
    wallet: Nullable(t.String()),
    accountCreatedAt: Nullable(t.Date()),
    instagram: t.Object({
        ...InstagramStateSchema.properties,
        checkedAt: Nullable(t.Date()),
        /** False when Meta could not be reached for this read. */
        followFresh: t.Boolean(),
    }),
    awaiting: t.Union([t.Literal("admin"), t.Literal("player")]),
    verifyBy: Nullable(t.Date()),
    drawTickets: t.Number(),
    tickets: TicketBreakdownSchema,
});

/** A reward row's settlement state; `amount` in human units. */
export const PayoutStateSchema = t.Object({
    status: AssetStatusSchema,
    amount: t.String(),
    txHash: Nullable(t.String()),
    statusChangedAt: t.Date(),
    settledAt: Nullable(t.Date()),
    expiresAt: Nullable(t.Date()),
    lastError: Nullable(t.String()),
});
export type PayoutState = Static<typeof PayoutStateSchema>;

export const GameDrawAdminSchema = t.Object({
    status: DrawStatusSchema,
    algorithm: t.String(),
    frozenAt: t.Date(),
    snapshotRoot: t.String(),
    totalTickets: t.Number(),
    participants: t.Number(),
    eligibleParticipants: t.Number(),
    drand: t.Object({
        round: t.Number(),
        roundTime: t.Date(),
        signed: t.Boolean(),
    }),
    candidates: t.Number(),
    candidateWindow: t.Boolean(),
    rejections: t.Array(
        t.Object({
            rank: t.Number(),
            pid: t.String(),
            reason: DrawRejectionReasonSchema,
            actor: t.String(),
            at: t.String(),
        })
    ),
    winner: Nullable(
        t.Object({
            identityGroupId: t.String(),
            wallet: Nullable(t.String()),
            confirmedBy: Nullable(t.String()),
            confirmedAt: Nullable(t.Date()),
            assetLogId: Nullable(t.String()),
            payout: Nullable(PayoutStateSchema),
        })
    ),
    candidate: Nullable(DrawCandidateSchema),
});
export type GameDrawAdmin = Static<typeof GameDrawAdminSchema>;

export const GameDrawResponseSchema = t.Object({
    draw: Nullable(GameDrawAdminSchema),
});

export const RejectCandidateBodySchema = t.Object({
    reason: DrawRejectionReasonSchema,
});

export const DrawVerificationSchema = t.Object({
    checks: t.Array(
        t.Object({
            id: t.UnionEnum(DRAW_CHECK_IDS),
            ok: t.Boolean(),
        })
    ),
});

export const RunDrawsResponseSchema = t.Object({
    frozen: t.Number(),
    drawn: t.Number(),
    advanced: t.Number(),
});

const OwedBucketSchema = t.Object({ amount: t.String(), count: t.Number() });

const OwedSchema = t.Object({
    due: OwedBucketSchema,
    depleted: OwedBucketSchema,
    processing: OwedBucketSchema,
    later: OwedBucketSchema,
});
export type BankOwed = Static<typeof OwedSchema>;

/** Token amounts are wei strings: an allowance can be `maxUint256`. */
export const FrakBankSchema = t.Object({
    address: t.String(),
    isOpen: t.Boolean(),
    checkedAt: t.Date(),
    tokens: t.Array(
        t.Object({
            symbol: StablecoinSchema,
            address: t.String(),
            decimals: t.Number(),
            balance: t.String(),
            allowance: t.String(),
            payable: t.String(),
            owed: OwedSchema,
            shortfall: t.String(),
        })
    ),
    merchants: t.Array(
        t.Object({
            merchantId: t.String(),
            name: t.String(),
            domain: t.String(),
            symbol: StablecoinSchema,
            owed: OwedSchema,
        })
    ),
    prizes: t.Array(
        t.Object({
            gameId: t.String(),
            prizeAmount: t.Number(),
            endsAt: t.Date(),
            confirmedAt: Nullable(t.Date()),
            payout: Nullable(PayoutStateSchema),
        })
    ),
});
export type FrakBank = Static<typeof FrakBankSchema>;

export const RecheckBankResponseSchema = t.Object({ requeued: t.Number() });

const ReferralLinkViewSchema = t.Object({
    id: t.String(),
    scope: t.String(),
    merchantId: Nullable(t.String()),
    referrerIdentityGroupId: t.String(),
    refereeIdentityGroupId: t.String(),
    source: t.String(),
    createdAt: t.Date(),
    removedAt: Nullable(t.Date()),
    endReason: Nullable(t.String()),
});

const Page = <T extends TSchema>(item: T) =>
    t.Object({ total: t.Number(), items: t.Array(item) });

export const IdentityLookupQuerySchema = t.Object({
    q: t.String({ minLength: 1, maxLength: 64 }),
});

export const IdentityLookupSchema = t.Object({
    groups: t.Array(
        t.Object({
            id: t.String(),
            createdAt: Nullable(t.Date()),
            mergedGroupIds: t.Array(t.String()),
            nodes: t.Array(
                t.Object({
                    type: t.String(),
                    value: t.String(),
                    merchantId: Nullable(t.String()),
                    createdAt: Nullable(t.Date()),
                    unlinkedAt: Nullable(t.Date()),
                })
            ),
        })
    ),
    instagram: t.Array(
        t.Object({
            identityGroupId: t.String(),
            ...InstagramStateSchema.properties,
        })
    ),
    referrers: t.Array(ReferralLinkViewSchema),
    referees: Page(ReferralLinkViewSchema),
    interactions: Page(
        t.Object({
            id: t.String(),
            type: t.String(),
            merchantId: Nullable(t.String()),
            createdAt: t.Date(),
            cancelledAt: Nullable(t.Date()),
            payload: t.Unknown(),
        })
    ),
    assets: Page(
        t.Object({
            id: t.String(),
            assetType: t.String(),
            amount: t.String(),
            status: t.String(),
            recipientType: t.String(),
            recipientWallet: Nullable(t.String()),
            merchantId: t.String(),
            createdAt: t.Date(),
            onchainTxHash: Nullable(t.String()),
        })
    ),
});
export type IdentityLookup = Static<typeof IdentityLookupSchema>;

export const SetupCodeBodySchema = t.Object({
    domain: t.String({ minLength: 1 }),
    /** The owner's wallet address, or their email when walletless. */
    owner: t.String({ minLength: 1 }),
});

export const SetupCodeResponseSchema = t.Object({
    domain: t.String(),
    setupCode: t.String(),
});

const CashbackBrandSchema = t.Object({
    merchantId: t.String(),
    name: t.Nullable(t.String()),
    domain: t.Nullable(t.String()),
    users: t.Number(),
    welcomeBonusCount: t.Number(),
    welcomeBonusEur: t.Number(),
    refereeCount: t.Number(),
    refereeEur: t.Number(),
    pendingEur: t.Number(),
    lastRewardAt: t.Date(),
});
export type CashbackBrand = Static<typeof CashbackBrandSchema>;

/** Cashback paid to buyers for a purchase, per brand, in EUR; cancelled and expired rewards are left out. */
export const CashbackRecapSchema = t.Array(CashbackBrandSchema);

const SdkActivityStatusSchema = t.Union([
    t.Object({ kind: t.Literal("active"), lastSeenAt: t.Date() }),
    t.Object({ kind: t.Literal("pending"), watchStartedAt: t.Date() }),
    t.Object({
        kind: t.Literal("silent"),
        since: t.Date(),
        lastSeenAt: Nullable(t.Date()),
    }),
]);

export const SdkActivityViewSchema = t.Object({
    merchantId: t.String(),
    name: t.String(),
    domain: t.String(),
    explorerEnabled: t.Boolean(),
    explorerHidden: t.Boolean(),
    hasActiveCampaign: t.Boolean(),
    status: SdkActivityStatusSchema,
    lastSeenAt: Nullable(t.Date()),
    watchStartedAt: t.Date(),
    pageCheck: Nullable(
        t.Object({
            result: t.Union([
                t.Literal("found"),
                t.Literal("missing"),
                t.Literal("unreachable"),
            ]),
            checkedAt: t.Date(),
        })
    ),
    silenceAlertedAt: Nullable(t.Date()),
});
export type SdkActivityView = Static<typeof SdkActivityViewSchema>;

export const SdkActivityListSchema = t.Object({
    silenceThresholdDays: t.Number(),
    merchants: t.Array(SdkActivityViewSchema),
});

export const SetExplorerHiddenBodySchema = t.Object({ hidden: t.Boolean() });
