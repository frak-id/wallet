import { rateLimitMiddleware, sessionContext } from "@backend-infrastructure";
import { t } from "@backend-utils";
import { Elysia } from "elysia";
import { OrchestrationContext } from "../../../../orchestration/context";
import { WalletPasskeysResponseSchema } from "../../../schemas";

/**
 * Every passkey actively bound to the session wallet, with its public key.
 * The wallet upgrade needs the full set to re-register each passkey on the
 * patched validator, since only the main one is readable from the chain alone.
 */
export const passkeysRoutes = new Elysia()
    .use(
        rateLimitMiddleware({
            bucket: "wallet-passkeys",
            windowMs: 60_000,
            maxRequests: 30,
        })
    )
    .use(sessionContext)
    .get(
        "/passkeys",
        async ({ walletSession }) => ({
            passkeys:
                await OrchestrationContext.orchestrators.authenticatorLookup.getWalletPasskeys(
                    walletSession.address
                ),
        }),
        {
            withWalletAuthent: true,
            response: {
                401: t.String(),
                200: WalletPasskeysResponseSchema,
            },
        }
    );
