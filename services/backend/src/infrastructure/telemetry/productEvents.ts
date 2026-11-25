import { log } from "@backend-infrastructure/external/logger";
import { getPostHog } from "../integrations/posthog/client";

/** Server-side product events, sent to the wallet's PostHog project. */
export type ProductEventMap = {
    game_joined: {
        game_id: string;
        source: "game_code" | "friend_signup" | "friend_code";
        newcomer: boolean;
    };
    referral_signup_completed: { referrer_identity_group_id: string };
    game_reward_unlocked: { recipient_type: string };
    instagram_declared: Record<string, never>;
    instagram_linked: { follows: boolean };
    instagram_follow_verified: Record<string, never>;
    game_draw_frozen: {
        game_id: string;
        participants: number;
        eligible_participants: number;
        total_tickets: number;
        drand_round: number;
    };
    game_draw_run: { game_id: string; candidates: number };
    game_candidate_window_started: { game_id: string; rank: number };
    game_winner_rejected: { game_id: string; rank: number; reason: string };
    game_winner_confirmed: {
        game_id: string;
        rank: number;
        prize_amount: number;
    };
    subscription_order_resolved: { kind: string; provider: string };
    subscription_plan_created: { campaign_id: string; steps: number };
    subscription_step_unlocked: { recipient_type: string; step: number };
    subscription_step_repriced: {
        recipient_type: string;
        step: number;
        delta: number;
    };
    subscription_plan_expired: { campaign_id: string; steps: number };
    subscription_plan_rearmed: { campaign_id: string; steps: number };
};

/** Personless `distinct_id` of events no player is behind. */
const BACKEND_DISTINCT_ID = "backend";

export const productEvents = {
    /** Fire and forget: no-op without a PostHog client, never throws into the caller. `null` = no player behind it. */
    track<K extends keyof ProductEventMap>(
        name: K,
        identityGroupId: string | null,
        properties: ProductEventMap[K]
    ): void {
        const posthog = getPostHog();
        if (!posthog) return;
        try {
            posthog.capture({
                distinctId: identityGroupId ?? BACKEND_DISTINCT_ID,
                event: name,
                properties: {
                    ...properties,
                    ...(identityGroupId && {
                        identity_group_id: identityGroupId,
                    }),
                    source_surface: "backend",
                },
                ...(!identityGroupId && {
                    options: { process_person_profile: false },
                }),
            });
        } catch (err) {
            log.warn({ err, event: name }, "Product event not sent");
        }
    },
};
