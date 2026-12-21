import { isRunningInProd } from "@frak-labs/app-essentials";

export function slackStageLabel(): string | undefined {
    return isRunningInProd ? undefined : (process.env.STAGE ?? "local");
}
