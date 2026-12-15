import { t } from "@backend-utils";
import type { Static, TSchema } from "elysia";
import {
    PROMOTION_MAX_BUDGET,
    PROMOTION_MAX_MULTIPLIER,
    PROMOTION_MIN_MULTIPLIER,
    PromotionCodeSchema,
    PromotionRecipientSchema,
    PromotionStatusSchema,
} from "../../domain/promotion/schemas";

const Nullable = <T extends TSchema>(schema: T) => t.Union([schema, t.Null()]);

const PromotionMerchantSchema = t.Object({
    id: t.String(),
    name: t.String(),
    domain: t.String(),
});

/** Amounts are in the Frak reward token (EURe), the unit of `budget`. */
const PromotionSpendSchema = t.Object({
    rewards: t.Number(),
    /** Pending, locked, processing or waiting on a bank top-up. */
    owed: t.Number(),
    paid: t.Number(),
    /** Refunded or expired, given back to the budget. */
    voided: t.Number(),
});
export type PromotionSpend = Static<typeof PromotionSpendSchema>;

export const PromotionAdminSchema = t.Object({
    id: t.String(),
    code: t.String(),
    name: t.String(),
    multiplier: t.Number(),
    recipients: t.Array(PromotionRecipientSchema),
    /** `null` boosts every brand listed on the explorer. */
    merchants: Nullable(t.Array(PromotionMerchantSchema)),
    startsAt: t.Date(),
    endsAt: t.Date(),
    budget: t.Number(),
    budgetUsed: t.Number(),
    status: PromotionStatusSchema,
    disabledAt: Nullable(t.Date()),
    createdBy: Nullable(t.String()),
    createdAt: t.Date(),
    spend: PromotionSpendSchema,
});
export type PromotionAdmin = Static<typeof PromotionAdminSchema>;

export const PromotionAdminListSchema = t.Object({
    promotions: t.Array(PromotionAdminSchema),
});

export const PromotionMerchantOptionSchema = t.Object({
    id: t.String(),
    name: t.String(),
    domain: t.String(),
    explorer: t.Boolean(),
});
export type PromotionMerchantOption = Static<
    typeof PromotionMerchantOptionSchema
>;

export const PromotionMerchantOptionListSchema = t.Object({
    merchants: t.Array(PromotionMerchantOptionSchema),
});

const promotionFields = {
    name: t.String({ minLength: 1, maxLength: 80 }),
    multiplier: t.Number({
        minimum: PROMOTION_MIN_MULTIPLIER,
        maximum: PROMOTION_MAX_MULTIPLIER,
    }),
    recipients: t.Array(PromotionRecipientSchema, {
        minItems: 1,
        uniqueItems: true,
    }),
    merchantIds: Nullable(
        t.Array(t.String({ format: "uuid" }), {
            minItems: 1,
            uniqueItems: true,
        })
    ),
    startsAt: t.Date(),
    endsAt: t.Date(),
    budget: t.Number({ exclusiveMinimum: 0, maximum: PROMOTION_MAX_BUDGET }),
};

export const CreatePromotionBodySchema = t.Object({
    code: PromotionCodeSchema,
    ...promotionFields,
});
export type CreatePromotionInput = Static<typeof CreatePromotionBodySchema>;

/** The code is what clients key on: it never changes once created. */
export const UpdatePromotionBodySchema = t.Partial(t.Object(promotionFields));
export type UpdatePromotionInput = Static<typeof UpdatePromotionBodySchema>;
