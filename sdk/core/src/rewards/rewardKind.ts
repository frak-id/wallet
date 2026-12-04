import type { RewardKind } from "../types";

/** Narrows an untrusted value (HTML attribute, URL param) to a {@link RewardKind}. */
export function parseRewardKind(value: unknown): RewardKind | undefined {
    return value === "subscription" || value === "purchase" ? value : undefined;
}
