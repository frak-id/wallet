import type { RewardKind } from "@frak-labs/core-sdk";
import { parseRewardKind } from "@frak-labs/core-sdk/rewards";

/** The placement's reward kind wins over the attribute, as `targetInteraction` does. */
export function resolveRewardKind(
    placementRewardKind: unknown,
    attribute: unknown
): RewardKind | undefined {
    return parseRewardKind(placementRewardKind) ?? parseRewardKind(attribute);
}
