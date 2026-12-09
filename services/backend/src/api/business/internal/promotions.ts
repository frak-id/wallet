import { t } from "@backend-utils";
import { Elysia } from "elysia";
import { OrchestrationContext } from "../../../orchestration/context";
import {
    CreatePromotionBodySchema,
    PromotionAdminListSchema,
    PromotionMerchantOptionListSchema,
    UpdatePromotionBodySchema,
} from "../../../orchestration/schemas";
import { businessSessionContext } from "../middleware/session";
import { actorOf } from "./actor";
import { IdSchema } from "./schemas";

const PromotionIdParamSchema = t.Object({
    promotionId: t.String({ format: "uuid" }),
});

const admin = () => OrchestrationContext.orchestrators.promotionAdmin;

/** Anything that can make the Frak bank pay more needs a fresh 2FA; disabling does not. */
export const internalPromotionRoutes = new Elysia({ prefix: "/promotions" })
    .use(businessSessionContext)
    .guard({ platformAdminAuthenticated: true })
    // The explorer caches its boosted rewards: a promotion edit shows there at once.
    .onAfterHandle(({ request }) => {
        if (request.method !== "GET") {
            OrchestrationContext.orchestrators.explorer.invalidateCache();
        }
    })
    .get("/", async () => ({ promotions: await admin().list() }), {
        response: { 200: PromotionAdminListSchema },
    })
    .get(
        "/merchants",
        async () => ({ merchants: await admin().merchantOptions() }),
        { response: { 200: PromotionMerchantOptionListSchema } }
    )
    .post(
        "/",
        async ({ body, businessSession }) =>
            admin().create(body, await actorOf(businessSession)),
        {
            requireStepUp: true,
            body: CreatePromotionBodySchema,
            response: { 200: IdSchema },
        }
    )
    .patch(
        "/:promotionId",
        ({ params, body }) => admin().update(params.promotionId, body),
        {
            requireStepUp: true,
            params: PromotionIdParamSchema,
            body: UpdatePromotionBodySchema,
            response: { 200: IdSchema },
        }
    )
    .post(
        "/:promotionId/enable",
        ({ params }) => admin().setEnabled(params.promotionId, true),
        {
            requireStepUp: true,
            params: PromotionIdParamSchema,
            response: { 200: IdSchema },
        }
    )
    .post(
        "/:promotionId/disable",
        ({ params }) => admin().setEnabled(params.promotionId, false),
        {
            params: PromotionIdParamSchema,
            response: { 200: IdSchema },
        }
    );
