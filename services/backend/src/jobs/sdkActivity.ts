import { isRunningInProd } from "@frak-labs/app-essentials";
import { tryWithAdvisoryLock } from "../infrastructure/persistence/postgres";
import { OrchestrationContext } from "../orchestration";
import { MutexCron } from "../utils/mutexCron";
import { SDK_ACTIVITY_ADVISORY_LOCK_KEY } from "./locks";
import { CronRegistry } from "./registry";

// Production only: most staging merchants are real sites whose SDK reports to production, so they would all read silent.
if (isRunningInProd) {
    CronRegistry.register(
        new MutexCron({
            name: "sdkActivity",
            pattern: "0 8 * * *",
            run: async ({ context: { logger } }) => {
                const outcome = await tryWithAdvisoryLock(
                    SDK_ACTIVITY_ADVISORY_LOCK_KEY,
                    () =>
                        OrchestrationContext.orchestrators.sdkActivity.runSilenceCheck(
                            new Date()
                        ),
                    "sdkActivity"
                );
                if (outcome.ran && outcome.result.silent > 0) {
                    logger.info(outcome.result, "SDK silence check");
                }
            },
        })
    );
}
