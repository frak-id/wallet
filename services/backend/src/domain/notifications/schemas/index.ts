import { t } from "@backend-utils";
import type { Static } from "elysia";

export const NotificationTypeSchema = t.Union([
    t.Literal("promotional"),
    t.Literal("reward_pending"),
    t.Literal("reward_settled"),
    t.Literal("reward_step_unlocked"),
    t.Literal("game_won"),
    t.Literal("game_candidate_drawn"),
    t.Literal("game_candidate_reminder"),
    t.Literal("game_opened"),
]);
export type NotificationType = Static<typeof NotificationTypeSchema>;

export const NotificationStatusSchema = t.Union([
    t.Literal("sent"),
    t.Literal("opened"),
]);
export type NotificationStatus = Static<typeof NotificationStatusSchema>;
