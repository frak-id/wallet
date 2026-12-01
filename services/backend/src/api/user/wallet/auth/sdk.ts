import { sessionContext } from "@backend-infrastructure";
import { t } from "@backend-utils";
import { Elysia } from "elysia";
import { OrchestrationContext } from "../../../../orchestration/context";

export const walletSdkRoutes = new Elysia({ prefix: "/sdk" })
    .use(sessionContext)
    // Generate a new token
    .get(
        "/generate",
        async ({ walletSession }) => {
            return await OrchestrationContext.orchestrators.walletSession.mintSdkJwt(
                { wallet: walletSession.address }
            );
        },
        {
            withWalletAuthent: true,
            response: {
                401: t.String(),
                200: t.Object({
                    token: t.String(),
                    expires: t.Number(),
                }),
            },
        }
    );
