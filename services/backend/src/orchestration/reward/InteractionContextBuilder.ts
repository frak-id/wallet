import type { Address } from "viem";
import type { ReferralLinkRepository } from "../../domain/attribution/repositories/ReferralLinkRepository";
import type { PurchaseContext } from "../../domain/campaign";
import { FRAK_REFERRAL_IDENTITY_GROUP_ID } from "../../domain/referral-code/constants";
import type { InteractionLogSelect } from "../../domain/rewards/db/schema";
import type {
    CustomPayload,
    GameJoinPayload,
    PurchasePayload,
} from "../../domain/rewards/types";
import { roundAmount } from "../../utils/numeric";
import type {
    CustomContext,
    InteractionContextResult,
    TypeSpecificContextResult,
} from "./types";

export class InteractionContextBuilder {
    constructor(
        private readonly referralLinkRepository: ReferralLinkRepository
    ) {}

    async build(
        interaction: InteractionLogSelect,
        merchantId: string,
        identityGroupId: string,
        walletAddress: Address | null
    ): Promise<InteractionContextResult> {
        // Single source of truth for the direct referrer: `referral_links`.
        // Merchant-scoped edges shadow cross-merchant edges via the
        // `findReferrerForReferee` ordering.
        const referrerLink =
            await this.referralLinkRepository.findReferrerForReferee(
                merchantId,
                identityGroupId
            );

        // No link: a user with a wallet is referred by Frak, nothing stored.
        const referrerIdentityGroupId =
            referrerLink?.referrerIdentityGroupId ??
            (walletAddress ? FRAK_REFERRAL_IDENTITY_GROUP_ID : null);

        const { trigger, typeContext } = this.buildTypeSpecific(interaction);

        return {
            trigger,
            context: {
                ...typeContext,
                attribution: { referrerIdentityGroupId },
                user: {
                    identityGroupId,
                    walletAddress,
                },
            },
            referralLinkId: referrerLink?.id ?? null,
        };
    }

    private buildTypeSpecific(
        interaction: InteractionLogSelect
    ): TypeSpecificContextResult {
        switch (interaction.type) {
            case "purchase": {
                const payload = interaction.payload as PurchasePayload;
                return {
                    trigger: "purchase",
                    typeContext: {
                        purchase: this.buildPurchaseContext(payload),
                    },
                };
            }

            case "referral":
                return {
                    trigger: "referral",
                    typeContext: {},
                };

            case "create_referral_link":
                return {
                    trigger: "create_referral_link",
                    typeContext: {},
                };

            case "custom": {
                const payload = interaction.payload as CustomPayload;
                return {
                    trigger: "custom",
                    typeContext: {
                        custom: this.buildCustomContext(payload),
                    },
                };
            }

            case "referral_signup":
                return {
                    trigger: "referral_signup",
                    typeContext: {},
                };

            case "game_join": {
                const payload = interaction.payload as GameJoinPayload;
                return {
                    trigger: "game_join",
                    typeContext: {
                        game: {
                            id: payload.gameId,
                            newcomer: payload.newcomer === true,
                        },
                    },
                };
            }
        }
    }

    private buildCustomContext(payload: CustomPayload): CustomContext {
        return {
            customType: payload.customType,
            data: payload.data,
        };
    }

    private buildPurchaseContext(payload: PurchasePayload): PurchaseContext {
        const { subscription } = payload;
        const resolved =
            subscription?.state === "resolved" ? subscription : undefined;
        const isCountedCheckout =
            resolved?.kind === "checkout" &&
            resolved.counted &&
            resolved.cyclesCovered > 0;

        return {
            isSubscription: resolved !== undefined,
            subscription:
                resolved && isCountedCheckout
                    ? {
                          kind: "checkout",
                          cyclesCovered: resolved.cyclesCovered,
                          cycleAmount: roundAmount(
                              resolved.merchandiseAmount /
                                  resolved.cyclesCovered
                          ),
                      }
                    : undefined,
            orderId: payload.orderId,
            amount: payload.amount,
            currency: payload.currency,
            items: payload.items.map((item) => ({
                productId: item.productId,
                name: item.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                totalPrice: item.totalPrice,
                sku: item.sku,
            })),
        };
    }
}
