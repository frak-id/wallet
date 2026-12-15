import { Elysia } from "elysia";
import { OrchestrationContext } from "../../../orchestration/context";
import { CashbackRecapSchema } from "../../../orchestration/schemas";
import { businessSessionContext } from "../middleware/session";

/** Read-only: no money moves, so no step-up. */
export const internalCashbackRoutes = new Elysia({ prefix: "/cashback" })
    .use(businessSessionContext)
    .guard({ platformAdminAuthenticated: true })
    .get("/", () => OrchestrationContext.orchestrators.cashbackRecap.recap(), {
        response: { 200: CashbackRecapSchema },
    });
