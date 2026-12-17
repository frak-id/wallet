import {
    log,
    type PgRunner,
    type PricingRepository,
} from "@backend-infrastructure";
import { type Address, isAddressEqual } from "viem";
import type { EstimatedRewardsResult } from "../../domain/campaign/schemas";
import type { EstimatedRewardService } from "../../domain/campaign/services/EstimatedRewardService";
import { FRAK_MERCHANT_ID } from "../../domain/merchant/constants";
import { isExplorerListed } from "../../domain/merchant/explorerListing";
import type { MerchantRepository } from "../../domain/merchant/repositories/MerchantRepository";
import {
    boostsRecipient,
    isPromotionLive,
    type PromotionRepository,
    type PromotionSelect,
    selectPromotion,
} from "../../domain/promotion";
import type { CreateAssetLogParams } from "../../domain/rewards/types";
import type { PolicyReward } from "../reward";
import { applyPromotionToItem, roundRewardAmount } from "./boost";

/** A Frak-paid boost, ready to insert once its budget is reserved. */
export type PlannedBoost = CreateAssetLogParams & {
    promotionId: string;
    tokenAddress: Address;
};

type PlanBoostsParams = {
    merchantId: string;
    rewards: PolicyReward[];
    /** When the interaction happened: a purchase on the last day keeps its boost. */
    at: Date;
    interactionLogId: string;
    referralLinkId: string | undefined;
    merchantDefaultToken: Address | undefined;
};

/** Applies Frak's promotional periods to brand rewards: estimates shown to users and the boosts paid. */
export class PromotionOrchestrator {
    constructor(
        private readonly promotions: PromotionRepository,
        private readonly merchants: MerchantRepository,
        private readonly pricing: PricingRepository,
        private readonly estimatedRewards: EstimatedRewardService
    ) {}

    /** The promotion boosting `merchantId`'s rewards at `at`, if any. */
    async forMerchant(
        merchantId: string,
        at = new Date()
    ): Promise<PromotionSelect | null> {
        if (merchantId === FRAK_MERCHANT_ID) return null;
        const live = await this.liveAt(at);
        if (live.length === 0) return null;
        const explorerListed = live.some((p) => p.merchantIds === null)
            ? await this.isExplorerListed(merchantId)
            : false;
        return selectPromotion(live, { merchantId, explorerListed }, at);
    }

    /** Same as {@link forMerchant} for brands already known to be on the explorer. */
    async forExplorerMerchants(
        merchantIds: string[],
        at = new Date()
    ): Promise<Map<string, PromotionSelect>> {
        const byMerchant = new Map<string, PromotionSelect>();
        const live = await this.liveAt(at);
        if (live.length === 0) return byMerchant;
        for (const merchantId of merchantIds) {
            if (merchantId === FRAK_MERCHANT_ID) continue;
            const promotion = selectPromotion(
                live,
                { merchantId, explorerListed: true },
                at
            );
            if (promotion) byMerchant.set(merchantId, promotion);
        }
        return byMerchant;
    }

    async getEstimatedRewards(
        merchantId: string
    ): Promise<EstimatedRewardsResult> {
        const [result, promotion] = await Promise.all([
            this.estimatedRewards.getEstimatedRewards(merchantId),
            this.forMerchant(merchantId),
        ]);
        if (!promotion) return result;
        return {
            ...result,
            rewards: result.rewards.map((item) =>
                applyPromotionToItem(item, promotion)
            ),
        };
    }

    /**
     * The boosts a promotion adds on top of `rewards`, paid by the Frak bank in
     * its own token. Budget is not reserved here: see {@link reserve}.
     */
    async planBoosts(params: PlanBoostsParams): Promise<PlannedBoost[]> {
        const promotion = await this.forMerchant(params.merchantId, params.at);
        if (!promotion) return [];
        const eligible = params.rewards.filter(
            (reward) =>
                reward.type === "token" &&
                !reward.held &&
                boostsRecipient(promotion, reward.recipient)
        );
        if (eligible.length === 0) return [];

        const [frakToken, frakBanks] = await Promise.all([
            this.merchants.getDefaultRewardToken(FRAK_MERCHANT_ID),
            this.merchants.getBankAddresses([FRAK_MERCHANT_ID]),
        ]);
        if (!(frakToken && frakBanks.has(FRAK_MERCHANT_ID))) {
            log.warn(
                { promotionId: promotion.id },
                "Promotion skipped: the Frak merchant has no reward token or bank"
            );
            return [];
        }

        const boosts: PlannedBoost[] = [];
        for (const reward of eligible) {
            const baseToken = reward.token ?? params.merchantDefaultToken;
            if (!baseToken) continue;
            const amount = await this.toFrakToken(
                reward.amount * (promotion.multiplier - 1),
                baseToken,
                frakToken
            );
            if (amount === null || amount <= 0) continue;
            boosts.push({
                identityGroupId: reward.recipientIdentityGroupId,
                merchantId: FRAK_MERCHANT_ID,
                campaignRuleId: null,
                promotionId: promotion.id,
                assetType: "token",
                amount,
                tokenAddress: frakToken,
                recipientType: reward.recipient,
                referralLinkId: params.referralLinkId,
                interactionLogId: params.interactionLogId,
                chainDepth: reward.chainDepth,
                expirationDays: reward.expirationDays,
                lockupSeconds: reward.lockupSeconds,
            });
        }
        return boosts;
    }

    /** Reserves each boost's budget in `tx`, all or nothing per boost; returns those that fit. */
    async reserve(
        boosts: PlannedBoost[],
        tx: PgRunner
    ): Promise<PlannedBoost[]> {
        const reserved: PlannedBoost[] = [];
        for (const boost of boosts) {
            if (
                await this.promotions.consume(
                    boost.promotionId,
                    boost.amount,
                    tx
                )
            ) {
                reserved.push(boost);
            }
        }
        return reserved;
    }

    /** `null` when either token has no price: the boost is skipped, never guessed. */
    private async toFrakToken(
        amount: number,
        from: Address,
        frakToken: Address
    ): Promise<number | null> {
        if (isAddressEqual(from, frakToken)) return roundRewardAmount(amount);
        const [fromPrice, frakPrice] = await Promise.all([
            this.pricing.getTokenPrice({ token: from }),
            this.pricing.getTokenPrice({ token: frakToken }),
        ]);
        if (!(fromPrice && frakPrice && frakPrice.eur > 0)) {
            log.warn(
                { from, frakToken },
                "Promotion boost skipped: token price unavailable"
            );
            return null;
        }
        return roundRewardAmount((amount * fromPrice.eur) / frakPrice.eur);
    }

    private async liveAt(at: Date): Promise<PromotionSelect[]> {
        const promotions = await this.promotions.findLive();
        return promotions.filter((promotion) => isPromotionLive(promotion, at));
    }

    private async isExplorerListed(merchantId: string): Promise<boolean> {
        const merchant = await this.merchants.findById(merchantId);
        return merchant ? isExplorerListed(merchant) : false;
    }
}
