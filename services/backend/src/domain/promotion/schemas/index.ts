import { t } from "@backend-utils";
import type { Static } from "elysia";
import { RecipientTypeSchema } from "../../rewards/schemas";

/** Who a promotion boosts: a campaign side, or the Frak welcome cashback. */
export const PromotionRecipientSchema = t.Union([
    ...RecipientTypeSchema.anyOf,
    t.Literal("welcome_bonus"),
]);
export type PromotionRecipient = Static<typeof PromotionRecipientSchema>;

export const PromotionStatusSchema = t.Union([
    t.Literal("scheduled"),
    t.Literal("live"),
    t.Literal("exhausted"),
    t.Literal("ended"),
    t.Literal("disabled"),
]);
export type PromotionStatus = Static<typeof PromotionStatusSchema>;

/** The tag clients key their display on, e.g. `CHRISTMAS_26`. */
export const PromotionCodeSchema = t.String({
    pattern: "^[A-Z0-9][A-Z0-9_-]{2,31}$",
});

/** Stored on three decimals: anything closer to 1 would boost by nothing. */
export const PROMOTION_MIN_MULTIPLIER = 1.01;
export const PROMOTION_MAX_MULTIPLIER = 10;
/** Well inside `numeric(18, 6)`, so a typo is a 400 rather than an overflow. */
export const PROMOTION_MAX_BUDGET = 1_000_000_000;

/** A live promotion as clients see it next to the reward it boosts. */
export const RewardPromotionSchema = t.Object({
    code: t.String(),
    name: t.String(),
    multiplier: t.Number(),
    recipients: t.Array(PromotionRecipientSchema),
    startsAt: t.String(),
    endsAt: t.String(),
});
export type RewardPromotion = Static<typeof RewardPromotionSchema>;
