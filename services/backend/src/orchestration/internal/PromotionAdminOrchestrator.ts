import { HttpError } from "@backend-utils";
import { FRAK_MERCHANT_ID } from "../../domain/merchant/constants";
import { isExplorerListed } from "../../domain/merchant/explorerListing";
import type { MerchantRepository } from "../../domain/merchant/repositories/MerchantRepository";
import type { PromotionSelect } from "../../domain/promotion/db/schema";
import type {
    PromotionPatch,
    PromotionRepository,
} from "../../domain/promotion/repositories/PromotionRepository";
import { promotionStatus } from "../../domain/promotion/selection";
import type {
    AssetLogRepository,
    PromotionSpendRow,
} from "../../domain/rewards/repositories/AssetLogRepository";
import type {
    CreatePromotionInput,
    PromotionAdmin,
    PromotionMerchantOption,
    UpdatePromotionInput,
} from "../schemas/promotionSchemas";

type MerchantRef = { id: string; name: string; domain: string };

const NO_SPEND = { rewards: 0, owed: 0, paid: 0, voided: 0 };

function toAdmin(
    promotion: PromotionSelect,
    merchantOf: Map<string, MerchantRef>,
    spend: PromotionSpendRow | undefined,
    now: Date
): PromotionAdmin {
    return {
        id: promotion.id,
        code: promotion.code,
        name: promotion.name,
        multiplier: promotion.multiplier,
        recipients: promotion.recipients,
        merchants:
            promotion.merchantIds?.map(
                (id) => merchantOf.get(id) ?? { id, name: "", domain: "" }
            ) ?? null,
        startsAt: promotion.startsAt,
        endsAt: promotion.endsAt,
        budget: promotion.budget,
        budgetUsed: promotion.budgetUsed,
        status: promotionStatus(promotion, now),
        disabledAt: promotion.disabledAt,
        createdBy: promotion.createdBy,
        createdAt: promotion.createdAt,
        spend: spend
            ? {
                  rewards: spend.rewards,
                  owed: spend.owed,
                  paid: spend.paid,
                  voided: spend.voided,
              }
            : NO_SPEND,
    };
}

function assertWindow(startsAt: Date, endsAt: Date): void {
    if (endsAt <= startsAt) {
        throw HttpError.badRequest(
            "INVALID_WINDOW",
            "A promotion must end after it starts"
        );
    }
}

/** Frak's promotional periods: a reward multiplier on some brands, paid by the Frak bank. */
export class PromotionAdminOrchestrator {
    constructor(
        private readonly promotions: PromotionRepository,
        private readonly merchants: MerchantRepository,
        private readonly assetLogs: AssetLogRepository
    ) {}

    async list(now = new Date()): Promise<PromotionAdmin[]> {
        const rows = await this.promotions.findAll();
        const merchantIds = [
            ...new Set(rows.flatMap((row) => row.merchantIds ?? [])),
        ];
        const [merchants, spends] = await Promise.all([
            this.merchants.findByIds(merchantIds),
            this.assetLogs.sumByPromotion(rows.map((row) => row.id)),
        ]);
        const merchantOf = new Map(merchants.map((m) => [m.id, m]));
        const spendOf = new Map(spends.map((s) => [s.promotionId, s]));
        return rows.map((row) =>
            toAdmin(row, merchantOf, spendOf.get(row.id), now)
        );
    }

    /** Every brand a promotion can target, explorer-listed first. */
    async merchantOptions(): Promise<PromotionMerchantOption[]> {
        const merchants = await this.merchants.findAll();
        return merchants
            .filter((m) => m.id !== FRAK_MERCHANT_ID)
            .map((m) => ({
                id: m.id,
                name: m.name,
                domain: m.domain,
                explorer: isExplorerListed(m),
            }))
            .sort(
                (a, b) =>
                    Number(b.explorer) - Number(a.explorer) ||
                    a.name.localeCompare(b.name)
            );
    }

    async create(
        input: CreatePromotionInput,
        actor: string,
        now = new Date()
    ): Promise<{ id: string }> {
        assertWindow(input.startsAt, input.endsAt);
        if (input.endsAt <= now) {
            throw HttpError.badRequest(
                "ALREADY_ENDED",
                "This promotion would already be over"
            );
        }
        await this.assertMerchants(input.merchantIds);
        const created = await this.promotions.create({
            code: input.code,
            name: input.name,
            multiplier: input.multiplier,
            recipients: input.recipients,
            merchantIds: input.merchantIds,
            startsAt: input.startsAt,
            endsAt: input.endsAt,
            budget: input.budget,
            createdBy: actor,
        });
        if (!created) {
            throw HttpError.conflict(
                "PROMOTION_CODE_TAKEN",
                `A promotion already uses ${input.code}`
            );
        }
        return { id: created.id };
    }

    async update(
        id: string,
        input: UpdatePromotionInput
    ): Promise<{ id: string }> {
        const current = await this.requirePromotion(id);
        assertWindow(
            input.startsAt ?? current.startsAt,
            input.endsAt ?? current.endsAt
        );
        if (input.budget !== undefined && input.budget < current.budgetUsed) {
            throw this.budgetBelowSpent();
        }
        if (input.merchantIds !== undefined) {
            await this.assertMerchants(input.merchantIds);
        }
        const patch: PromotionPatch = {
            name: input.name,
            multiplier: input.multiplier,
            recipients: input.recipients,
            merchantIds: input.merchantIds,
            startsAt: input.startsAt,
            endsAt: input.endsAt,
            budget: input.budget,
        };
        const updated = await this.promotions.update(id, patch);
        // A boost reserved meanwhile can push the spent amount above the new budget.
        if (!updated) throw this.budgetBelowSpent();
        return { id: updated.id };
    }

    async setEnabled(id: string, enabled: boolean): Promise<{ id: string }> {
        const updated = await this.promotions.setDisabled(id, !enabled);
        if (!updated) throw this.notFound();
        return { id: updated.id };
    }

    private async requirePromotion(id: string): Promise<PromotionSelect> {
        const promotion = await this.promotions.findById(id);
        if (!promotion) throw this.notFound();
        return promotion;
    }

    private async assertMerchants(merchantIds: string[] | null): Promise<void> {
        if (merchantIds === null) return;
        if (merchantIds.includes(FRAK_MERCHANT_ID)) {
            throw HttpError.badRequest(
                "INVALID_MERCHANT",
                "Frak's own rewards cannot be boosted"
            );
        }
        const found = await this.merchants.findByIds(merchantIds);
        if (found.length !== merchantIds.length) {
            throw HttpError.badRequest(
                "UNKNOWN_MERCHANT",
                "Some of these brands do not exist"
            );
        }
    }

    private notFound(): HttpError {
        return HttpError.notFound(
            "PROMOTION_NOT_FOUND",
            "This promotion does not exist"
        );
    }

    private budgetBelowSpent(): HttpError {
        return HttpError.badRequest(
            "BUDGET_BELOW_SPENT",
            "The budget cannot go below what the promotion already spent"
        );
    }
}
