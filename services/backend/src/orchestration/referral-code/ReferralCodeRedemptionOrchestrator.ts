import { log } from "@backend-infrastructure";
import { HttpError } from "@backend-utils";
import type { ReferralLinkRepository } from "../../domain/attribution/repositories/ReferralLinkRepository";
import type { GameSelect } from "../../domain/game/db/schema";
import type { GameRepository } from "../../domain/game/repositories/GameRepository";
import type { GameSummary } from "../../domain/game/schemas";
import type { IdentityRepository } from "../../domain/identity/repositories/IdentityRepository";
import { NEWCOMER_WINDOW_MS } from "../../domain/referral-code/constants";
import type { ReferralCodeSelect } from "../../domain/referral-code/db/schema";
import type {
    RedeemContext,
    ReferralCodeKind,
} from "../../domain/referral-code/schemas";
import type { ReferralCodeService } from "../../domain/referral-code/services/ReferralCodeService";
import type { InteractionLogRepository } from "../../domain/rewards/repositories/InteractionLogRepository";
import type { FrakGameOrchestrator } from "../game";

/** Why a code left the referrer slot as it was. */
type LinkRefusal = "WOULD_CYCLE" | "ALREADY_REDEEMED";

type RedeemParams = {
    code: string;
    refereeIdentityGroupId: string;
    context?: RedeemContext;
};

export type RedeemResult = {
    referrerIdentityGroupId: string;
    kind: ReferralCodeKind;
    /** The game joined: its own code, or the current open game on a friend's code. */
    game?: GameSummary;
    /** Join reward: only a new user who entered the game code at signup, once. */
    gameReward?: number;
    /** The caller's signup reward, set when a friend's signup was recorded. */
    signupReward?: number;
};

export class ReferralCodeRedemptionOrchestrator {
    constructor(
        private readonly referralCodeService: ReferralCodeService,
        private readonly referralLinkRepository: ReferralLinkRepository,
        private readonly identityRepository: IdentityRepository,
        private readonly interactionLogRepository: InteractionLogRepository,
        private readonly gameRepository: GameRepository,
        private readonly frakGame: FrakGameOrchestrator
    ) {}

    /**
     * Redeem a referral code: a friend's code sets the caller's cross-merchant
     * referrer and joins the open game (keeping a referrer already in place), a
     * game code joins its game; a Frak code without a game is not redeemable.
     * `HttpError`s: 404 `NOT_FOUND`, 400 `SELF_REFERRAL`, 409 `WOULD_CYCLE`,
     * `ALREADY_REDEEMED`, `GAME_CLOSED`.
     */
    async redeem(params: RedeemParams): Promise<RedeemResult> {
        const referralCode = await this.referralCodeService.findByCode(
            params.code
        );
        if (!referralCode) {
            throw codeNotFound();
        }
        if (referralCode.kind === "user") {
            return this.redeemFriendCode(referralCode, params);
        }

        const game = await this.gameRepository.findByReferralCodeId(
            referralCode.id
        );
        if (!game) throw codeNotFound();
        return this.joinGame(game, referralCode, params);
    }

    /** With a game open, a referrer already in place is kept and the user joins all the same. */
    private async redeemFriendCode(
        referralCode: ReferralCodeSelect,
        params: RedeemParams
    ): Promise<RedeemResult> {
        const referee = params.refereeIdentityGroupId;
        // Every read before the link: a failed read must leave nothing written.
        const signupPlan = (await this.paysSignup(params))
            ? await this.frakGame.planSignup()
            : null;
        const open = signupPlan
            ? (signupPlan.game ?? null)
            : await this.frakGame.findOpenGame();

        const refusal = await this.linkReferrer(referralCode, params);
        if (refusal && !open) throw linkRefusalError(refusal);

        const base = {
            referrerIdentityGroupId: referralCode.ownerIdentityGroupId,
            kind: referralCode.kind,
        };
        if (signupPlan && !refusal) {
            const signup = await this.frakGame.applySignup(
                signupPlan,
                referralCode,
                referee
            );
            return { ...base, game: signup.game, signupReward: signup.reward };
        }
        if (open) await this.frakGame.joinWithFriendCode(open.game, referee);
        return { ...base, game: open?.summary };
    }

    private async paysSignup({
        refereeIdentityGroupId,
        context,
    }: RedeemParams): Promise<boolean> {
        if (context !== "onboarding") return false;
        return this.isNewAccount(refereeIdentityGroupId);
    }

    /** `null` once linked; a refusal leaves the current referrer in place. */
    private async linkReferrer(
        referralCode: ReferralCodeSelect,
        { refereeIdentityGroupId }: RedeemParams
    ): Promise<LinkRefusal | null> {
        if (referralCode.ownerIdentityGroupId === refereeIdentityGroupId) {
            throw HttpError.badRequest(
                "SELF_REFERRAL",
                "Cannot redeem your own referral code"
            );
        }

        const wouldCycle = await this.referralLinkRepository.wouldCreateCycle(
            referralCode.ownerIdentityGroupId,
            refereeIdentityGroupId
        );
        if (wouldCycle) return "WOULD_CYCLE";

        const created = await this.createCrossMerchantLink(
            referralCode,
            refereeIdentityGroupId
        );
        // Partial-unique: someone already holds the slot.
        if (!created) return "ALREADY_REDEEMED";

        log.info(
            {
                referralCodeId: referralCode.id,
                ownerIdentityGroupId: referralCode.ownerIdentityGroupId,
                refereeIdentityGroupId,
                kind: referralCode.kind,
            },
            "Referral code redeemed"
        );
        return null;
    }

    private createCrossMerchantLink(
        referralCode: ReferralCodeSelect,
        refereeIdentityGroupId: string
    ) {
        return this.referralLinkRepository.create({
            scope: "cross_merchant",
            merchantId: null,
            referrerIdentityGroupId: referralCode.ownerIdentityGroupId,
            refereeIdentityGroupId,
            source: "code",
            sourceData: { type: "code", codeId: referralCode.id },
        });
    }

    /**
     * Joining never touches the referrer, so any user can join the game, but
     * only a newcomer (new account, onboarding, no purchase) earns the join reward.
     */
    private async joinGame(
        game: GameSelect,
        referralCode: ReferralCodeSelect,
        { refereeIdentityGroupId, context }: RedeemParams
    ): Promise<RedeemResult> {
        const newcomer = await this.isNewcomer(refereeIdentityGroupId, context);
        const joined = await this.frakGame.joinGame(
            game,
            refereeIdentityGroupId,
            newcomer
        );

        log.info(
            { gameId: game.id, refereeIdentityGroupId, newcomer },
            "Game joined"
        );

        return {
            referrerIdentityGroupId: referralCode.ownerIdentityGroupId,
            kind: referralCode.kind,
            ...joined,
        };
    }

    private async isNewAccount(identityGroupId: string): Promise<boolean> {
        const group =
            await this.identityRepository.findGroupById(identityGroupId);
        if (!group?.createdAt) return false;
        return Date.now() - group.createdAt.getTime() <= NEWCOMER_WINDOW_MS;
    }

    private async isNewcomer(
        refereeIdentityGroupId: string,
        context: RedeemContext | undefined
    ): Promise<boolean> {
        if (context !== "onboarding") return false;
        const [isNew, hasPurchase] = await Promise.all([
            this.isNewAccount(refereeIdentityGroupId),
            this.interactionLogRepository.hasPurchaseForGroup(
                refereeIdentityGroupId
            ),
        ]);
        return isNew && !hasPurchase;
    }
}

function codeNotFound(): HttpError {
    return HttpError.notFound("NOT_FOUND", "Referral code not found");
}

function linkRefusalError(refusal: LinkRefusal): HttpError {
    return refusal === "WOULD_CYCLE"
        ? HttpError.conflict(
              "WOULD_CYCLE",
              "Redemption would create a referral cycle"
          )
        : HttpError.conflict(
              "ALREADY_REDEEMED",
              "A cross-merchant referrer is already registered"
          );
}
