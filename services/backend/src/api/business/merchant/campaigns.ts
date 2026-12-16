import type { BudgetUsed } from "@backend-domain/campaign/schemas";
import { tokenMetadataRepository } from "@backend-infrastructure";
import { HttpError, t } from "@backend-utils";
import { currentStablecoinsList } from "@frak-labs/app-essentials";
import { Elysia, status } from "elysia";
import type { Address } from "viem";
import {
    type BudgetConfig,
    CampaignContext,
    CampaignResponseSchema,
    type CampaignRuleDefinition,
    type CampaignStatus,
    type RewardDefinition,
} from "../../../domain/campaign";
import {
    CampaignBankContext,
    computeDistributionStatus,
} from "../../../domain/campaign-bank";
import type { DistributionStatus } from "../../../domain/campaign-bank/schemas";
import { MerchantContext } from "../../../domain/merchant";
import { PurchasesContext } from "../../../domain/purchases/context";
import { OrchestrationContext } from "../../../orchestration/context";
import {
    CampaignCreateBodySchema,
    type CampaignListItem,
    CampaignListResponseSchema,
    type CampaignListReward,
    CampaignUpdateBodySchema,
    MerchantCampaignParamSchema,
    MerchantIdParamSchema,
} from "../../schemas";
import {
    businessSessionContext,
    StepUpRequired401,
} from "../middleware/session";

/** Resolve reward tokens; holding rewards is reserved to Frak Game rules. */
export function toMerchantRule(
    { holdUntilReleased: _held, ...rule }: CampaignRuleDefinition,
    defaultRewardToken: Address | null
): CampaignRuleDefinition {
    return {
        ...rule,
        rewards: rule.rewards.map((reward) => ({
            ...reward,
            token: reward.token ?? defaultRewardToken ?? undefined,
        })),
    };
}

async function getTokenDecimals(): Promise<Map<Address, number>> {
    const decimals = new Map<Address, number>();

    await Promise.all(
        currentStablecoinsList.map(async (token) => {
            const d = await tokenMetadataRepository.getDecimals({ token });
            decimals.set(token, d);
        })
    );

    return decimals;
}

function formatCampaign(
    campaign: {
        id: string;
        merchantId: string;
        name: string;
        status: CampaignStatus;
        priority: number;
        rule: CampaignRuleDefinition;
        metadata: unknown;
        budgetConfig: BudgetConfig | null;
        budgetUsed: BudgetUsed | null;
        expiresAt: Date | null;
        publishedAt: Date | null;
        createdAt: Date;
        updatedAt: Date;
    },
    bankDistributionStatus?: DistributionStatus
) {
    const budgetConfig = Array.isArray(campaign.budgetConfig)
        ? campaign.budgetConfig
        : null;
    const budgetUsed =
        campaign.budgetUsed &&
        typeof campaign.budgetUsed === "object" &&
        Object.keys(campaign.budgetUsed).length > 0
            ? campaign.budgetUsed
            : null;

    return {
        id: campaign.id,
        merchantId: campaign.merchantId,
        name: campaign.name,
        status: campaign.status,
        priority: campaign.priority,
        rule: campaign.rule,
        metadata: campaign.metadata ?? null,
        budgetConfig,
        budgetUsed,
        bankDistributionStatus: bankDistributionStatus ?? null,
        expiresAt: campaign.expiresAt?.toISOString() ?? null,
        publishedAt: campaign.publishedAt?.toISOString() ?? null,
        createdAt: campaign.createdAt.toISOString(),
        updatedAt: campaign.updatedAt.toISOString(),
    };
}

export function toRewardSummary(reward: RewardDefinition): CampaignListReward {
    const { recipient, cycles } = reward;
    switch (reward.amountType) {
        case "fixed":
            return {
                recipient,
                cycles,
                amountType: "fixed",
                amount: reward.amount,
            };
        case "percentage":
            return {
                recipient,
                cycles,
                amountType: "percentage",
                percent: reward.percent,
            };
        case "tiered":
            return {
                recipient,
                cycles,
                amountType: "tiered",
                tiers: reward.tiers,
            };
    }
}

/**
 * A subscription campaign only goes live with a provider to classify its orders.
 * A disconnected merchant has none; one whose token was rejected keeps it until repaired.
 */
async function assertSubscriptionProvider(campaign: {
    merchantId: string;
    rule: CampaignRuleDefinition;
}): Promise<void> {
    if (!campaign.rule.subscription) return;
    const webhook =
        await PurchasesContext.repositories.purchase.getWebhookByMerchantId(
            campaign.merchantId
        );
    const { provider } =
        PurchasesContext.services.subscriptionConnection.statusOf(webhook);
    if (provider !== null) return;
    throw HttpError.conflict(
        "SUBSCRIPTION_PROVIDER_REQUIRED",
        "Connect a subscription provider before a subscription campaign goes live"
    );
}

export async function getCampaignForMerchant(
    merchantId: string,
    campaignId: string
) {
    const campaign =
        await CampaignContext.services.management.getById(campaignId);
    if (!campaign || campaign.merchantId !== merchantId) return null;
    return campaign;
}

export function resolveRewardToken(
    rule: CampaignRuleDefinition,
    defaultRewardToken: Address | null
): Address | undefined {
    return (
        rule.rewards?.find((reward) => reward.token)?.token ??
        defaultRewardToken ??
        undefined
    );
}

function toListItem(
    campaign: {
        id: string;
        name: string;
        status: CampaignStatus;
        rule: CampaignRuleDefinition;
        budgetConfig: BudgetConfig | null;
        budgetUsed: BudgetUsed | null;
        expiresAt: Date | null;
        publishedAt: Date | null;
        createdAt: Date;
    },
    defaultRewardToken: Address | null
): Omit<CampaignListItem, "stats"> {
    return {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        rewards: (campaign.rule.rewards ?? []).map(toRewardSummary),
        rewardToken: resolveRewardToken(campaign.rule, defaultRewardToken),
        budgetConfig: Array.isArray(campaign.budgetConfig)
            ? campaign.budgetConfig
            : null,
        budgetUsed:
            campaign.budgetUsed &&
            typeof campaign.budgetUsed === "object" &&
            Object.keys(campaign.budgetUsed).length > 0
                ? campaign.budgetUsed
                : null,
        expiresAt: campaign.expiresAt?.toISOString() ?? null,
        publishedAt: campaign.publishedAt?.toISOString() ?? null,
        createdAt: campaign.createdAt.toISOString(),
    };
}

export const merchantCampaignsRoutes = new Elysia({
    prefix: "/:merchantId/campaigns",
})
    .use(businessSessionContext)
    .get(
        "",
        async ({ params: { merchantId }, query }) => {
            const statusFilter = query.status
                ? (query.status.split(",") as CampaignStatus[])
                : undefined;

            const [campaigns, bankStatus, stats, merchant] = await Promise.all([
                CampaignContext.services.management.getByMerchant(
                    merchantId,
                    statusFilter
                ),
                CampaignBankContext.services.campaignBank.getBankStatus(
                    merchantId
                ),
                OrchestrationContext.orchestrators.campaignStats.getStatsForMerchant(
                    merchantId
                ),
                MerchantContext.repositories.merchant.findById(merchantId),
            ]);

            let bankDistributionStatus: DistributionStatus = "not_deployed";
            if (bankStatus.bankAddress) {
                const [onChainState, tokenDecimals] = await Promise.all([
                    CampaignBankContext.repositories.campaignBank.getBankOnChainState(
                        bankStatus.bankAddress,
                        currentStablecoinsList
                    ),
                    getTokenDecimals(),
                ]);
                bankDistributionStatus = computeDistributionStatus(
                    onChainState,
                    tokenDecimals
                );
            }

            const statsById = new Map(stats.map((s) => [s.campaignId, s]));

            return {
                bankDistributionStatus,
                campaigns: campaigns.map((campaign) => ({
                    ...toListItem(
                        campaign,
                        merchant?.defaultRewardToken ?? null
                    ),
                    stats: statsById.get(campaign.id) ?? null,
                })),
            };
        },
        {
            requireMerchantAccess: true,
            params: MerchantIdParamSchema,
            query: t.Object({
                status: t.Optional(t.String()),
            }),
            response: {
                200: CampaignListResponseSchema,
                401: t.String(),
                403: t.String(),
            },
        }
    )
    .get(
        "/:campaignId",
        async ({ params: { merchantId, campaignId } }) => {
            const campaign = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!campaign) {
                return status(404, "Campaign not found");
            }

            const bankStatus =
                await CampaignBankContext.services.campaignBank.getBankStatus(
                    merchantId
                );

            let distributionStatus: DistributionStatus = "not_deployed";
            if (bankStatus.bankAddress) {
                const [onChainState, tokenDecimals] = await Promise.all([
                    CampaignBankContext.repositories.campaignBank.getBankOnChainState(
                        bankStatus.bankAddress,
                        currentStablecoinsList
                    ),
                    getTokenDecimals(),
                ]);
                distributionStatus = computeDistributionStatus(
                    onChainState,
                    tokenDecimals
                );
            }

            return formatCampaign(campaign, distributionStatus);
        },
        {
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            response: {
                200: CampaignResponseSchema,
                401: t.String(),
                403: t.String(),
                404: t.String(),
            },
        }
    )
    .post(
        "",
        async ({ params: { merchantId }, body }) => {
            const merchant =
                await MerchantContext.repositories.merchant.findById(
                    merchantId
                );
            const rule = toMerchantRule(
                body.rule as CampaignRuleDefinition,
                merchant?.defaultRewardToken ?? null
            );

            const campaign = await CampaignContext.services.management.create({
                merchantId,
                name: body.name,
                rule,
                metadata: body.metadata,
                budgetConfig: body.budgetConfig,
                expiresAt: body.expiresAt
                    ? new Date(body.expiresAt)
                    : undefined,
                priority: body.priority,
            });

            return formatCampaign(campaign, undefined);
        },
        {
            requireMerchantAccess: true,
            params: MerchantIdParamSchema,
            body: CampaignCreateBodySchema,
            response: {
                200: CampaignResponseSchema,
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: t.String(),
                403: t.String(),
            },
        }
    )
    .put(
        "/:campaignId",
        async ({ params: { merchantId, campaignId }, body }) => {
            const existing = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!existing) {
                return status(404, "Campaign not found");
            }

            const merchant =
                await MerchantContext.repositories.merchant.findById(
                    merchantId
                );
            const defaultRewardToken = merchant?.defaultRewardToken ?? null;
            const resolvedRule = body.rule
                ? toMerchantRule(
                      body.rule as CampaignRuleDefinition,
                      defaultRewardToken
                  )
                : undefined;

            const updated = await CampaignContext.services.management.update(
                campaignId,
                {
                    name: body.name,
                    rule: resolvedRule,
                    metadata: body.metadata,
                    budgetConfig: body.budgetConfig,
                    expiresAt: body.expiresAt
                        ? new Date(body.expiresAt)
                        : body.expiresAt === null
                          ? null
                          : undefined,
                    startDate: body.startDate
                        ? new Date(body.startDate)
                        : body.startDate === null
                          ? null
                          : undefined,
                    priority: body.priority,
                },
                defaultRewardToken ?? undefined
            );

            return formatCampaign(updated, undefined);
        },
        {
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            body: CampaignUpdateBodySchema,
            response: {
                200: CampaignResponseSchema,
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: t.String(),
                403: t.String(),
                404: t.String(),
            },
        }
    )
    .post(
        "/:campaignId/publish",
        async ({ params: { merchantId, campaignId } }) => {
            const existing = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!existing) {
                return status(404, "Campaign not found");
            }
            await assertSubscriptionProvider(existing);

            const merchant =
                await MerchantContext.repositories.merchant.findById(
                    merchantId
                );
            const updated = await CampaignContext.services.management.publish(
                campaignId,
                merchant?.defaultRewardToken ?? undefined
            );

            return formatCampaign(updated, undefined);
        },
        {
            // Campaign publish is a sensitive action (§4.8) — pause/resume/
            // archive stay step-up-free (low risk).
            requireStepUp: true,
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            response: {
                200: CampaignResponseSchema,
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: StepUpRequired401,
                403: t.String(),
                404: t.String(),
            },
        }
    )
    .post(
        "/:campaignId/pause",
        async ({ params: { merchantId, campaignId } }) => {
            const existing = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!existing) {
                return status(404, "Campaign not found");
            }

            const updated =
                await CampaignContext.services.management.pause(campaignId);

            return formatCampaign(updated, undefined);
        },
        {
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            response: {
                200: CampaignResponseSchema,
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: t.String(),
                403: t.String(),
                404: t.String(),
            },
        }
    )
    .post(
        "/:campaignId/resume",
        async ({ params: { merchantId, campaignId } }) => {
            const existing = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!existing) {
                return status(404, "Campaign not found");
            }
            await assertSubscriptionProvider(existing);

            const updated =
                await CampaignContext.services.management.resume(campaignId);

            return formatCampaign(updated, undefined);
        },
        {
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            response: {
                200: CampaignResponseSchema,
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: t.String(),
                403: t.String(),
                404: t.String(),
            },
        }
    )
    .post(
        "/:campaignId/archive",
        async ({ params: { merchantId, campaignId } }) => {
            const existing = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!existing) {
                return status(404, "Campaign not found");
            }

            const updated =
                await CampaignContext.services.management.archive(campaignId);

            return formatCampaign(updated, undefined);
        },
        {
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            response: {
                200: CampaignResponseSchema,
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: t.String(),
                403: t.String(),
                404: t.String(),
            },
        }
    )
    .delete(
        "/:campaignId",
        async ({ params: { merchantId, campaignId } }) => {
            const existing = await getCampaignForMerchant(
                merchantId,
                campaignId
            );
            if (!existing) {
                return status(404, "Campaign not found");
            }

            await CampaignContext.services.management.delete(campaignId);

            return status(204);
        },
        {
            requireMerchantAccess: true,
            params: MerchantCampaignParamSchema,
            response: {
                204: t.Void(),
                400: t.ErrorResponse,
                409: t.ErrorResponse,
                401: t.String(),
                403: t.String(),
                404: t.String(),
            },
        }
    );
