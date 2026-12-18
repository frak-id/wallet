import { t } from "@backend-utils";
import { Elysia } from "elysia";
import { SDK_SILENCE_THRESHOLD_DAYS } from "../../../domain/merchant/sdkActivity";
import { OrchestrationContext } from "../../../orchestration/context";
import {
    SdkActivityListSchema,
    SetExplorerHiddenBodySchema,
} from "../../../orchestration/schemas";
import { businessSessionContext } from "../middleware/session";
import { actorOf } from "./actor";
import { IdSchema } from "./schemas";

const MerchantParamSchema = t.Object({
    merchantId: t.String({ format: "uuid" }),
});

export const internalSdkActivityRoutes = new Elysia()
    .use(businessSessionContext)
    .guard({ platformAdminAuthenticated: true })
    .get(
        "/sdk-activity",
        async () => ({
            silenceThresholdDays: SDK_SILENCE_THRESHOLD_DAYS,
            merchants:
                await OrchestrationContext.orchestrators.sdkActivity.list(
                    new Date()
                ),
        }),
        { response: { 200: SdkActivityListSchema } }
    )
    .put(
        "/merchants/:merchantId/explorer",
        async ({ params, body, businessSession }) => {
            await OrchestrationContext.orchestrators.explorer.setHidden(
                params.merchantId,
                body.hidden,
                await actorOf(businessSession)
            );
            return { id: params.merchantId };
        },
        {
            requireStepUp: false,
            params: MerchantParamSchema,
            body: SetExplorerHiddenBodySchema,
            response: { 200: IdSchema },
        }
    );
