import type { SdkConfig } from "@frak-labs/backend-elysia/domain/merchant";
import type { RewardKind } from "@frak-labs/core-sdk";
import type { RewardKindChoice } from "./types";

export function valueOrNull(value: string): string | null {
    return value.trim() === "" ? null : value;
}

export function valueOrUndefined(value: string): string | undefined {
    return value.trim() === "" ? undefined : value;
}

export function rewardKindToChoice(
    rewardKind: RewardKind | undefined
): RewardKindChoice {
    return rewardKind ?? "all";
}

export function choiceToRewardKind(
    choice: RewardKindChoice
): RewardKind | undefined {
    return choice === "all" ? undefined : choice;
}

export function getSdkConfig(
    sdkConfig: SdkConfig | null | undefined
): SdkConfig {
    return sdkConfig ?? {};
}

export function updatePlacement(
    sdkConfig: SdkConfig,
    placementId: string,
    update: (
        placement: NonNullable<NonNullable<SdkConfig["placements"]>[string]>
    ) => NonNullable<NonNullable<SdkConfig["placements"]>[string]>
) {
    const currentPlacements = sdkConfig.placements ?? {};
    const currentPlacement = currentPlacements[placementId] ?? {};

    return {
        ...currentPlacements,
        [placementId]: update(currentPlacement),
    };
}
