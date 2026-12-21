import { Elysia } from "elysia";
import { internalBankRoutes } from "./bank";
import { internalCashbackRoutes } from "./cashback";
import { internalGameRoutes } from "./game";
import { internalPromotionRoutes } from "./promotions";
import { internalSdkActivityRoutes } from "./sdkActivity";
import { internalToolRoutes } from "./tools";

/** Frak's internal tools: every route is platform-admin only, guarded in each group. */
export const internalRoutes = new Elysia({ prefix: "/internal" })
    .use(internalGameRoutes)
    .use(internalBankRoutes)
    .use(internalCashbackRoutes)
    .use(internalPromotionRoutes)
    .use(internalSdkActivityRoutes)
    .use(internalToolRoutes);
