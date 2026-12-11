import { JwtContext, log, rateLimitMiddleware } from "@backend-infrastructure";
import { t } from "@backend-utils";
import { Elysia, status } from "elysia";
import { WalletAuthResponseDto } from "../../../../domain/auth";
import { emailRoutes } from "./email";
import { emailStatusRoutes } from "./emailStatus";
import { loginRoutes } from "./login";
import { passkeysRoutes } from "./passkeys";
import { recoverRoutes } from "./recover";
import { recoveryRoutes } from "./recovery";
import { registerRoutes } from "./register";
import { walletSdkRoutes } from "./sdk";

export const authRoutes = new Elysia({ prefix: "/auth" })
    // Before the shared limiter: the wallet upgrade must not compete with logins on one IP
    .use(passkeysRoutes)
    .use(
        rateLimitMiddleware({
            bucket: "wallet-auth",
            windowMs: 60_000,
            maxRequests: 10,
        })
    )
    .use(walletSdkRoutes)
    .use(loginRoutes)
    .use(registerRoutes)
    .use(recoverRoutes)
    .use(emailStatusRoutes)
    .use(emailRoutes)
    .use(recoveryRoutes)
    // Logout
    .post("/logout", async ({ cookie: { businessAuth } }) => {
        businessAuth.remove();
    })
    // Decode token
    .get(
        "/session",
        async ({ headers: { "x-wallet-auth": walletAuth } }) => {
            if (!walletAuth) {
                return status(404, "No wallet session found");
            }

            // Decode it
            const decodedSession = await JwtContext.wallet.verify(walletAuth);
            if (!decodedSession) {
                log.error({ decodedSession }, "Error decoding session");
                return status(404, "Invalid wallet session");
            }

            return { ...decodedSession, token: walletAuth };
        },
        {
            response: {
                404: t.String(),
                200: t.Omit(WalletAuthResponseDto, ["sdkJwt"]),
            },
        }
    );
