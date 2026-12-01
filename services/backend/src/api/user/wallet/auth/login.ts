import { JwtContext, viemClient } from "@backend-infrastructure";
import { t } from "@backend-utils";
import { Elysia, status } from "elysia";
import { verifyMessage } from "viem/actions";
import {
    AuthContext,
    checkLoginChallenge,
    WalletAuthResponseDto,
} from "../../../../domain/auth";
import { OrchestrationContext } from "../../../../orchestration/context";
import { FrakClientIdHeaderSchema } from "../../../schemas";

export const loginRoutes = new Elysia()
    .guard({
        headers: FrakClientIdHeaderSchema,
    })
    .post(
        "/ecdsaLogin",
        async ({
            headers,
            body: {
                expectedChallenge,
                signature,
                wallet,
                demoPkey,
                merchantId,
                proof,
            },
        }) => {
            // Bound the replay window before spending a signature check:
            // the challenge is embedded in the signed message below, so a
            // captured payload cannot be re-dated.
            const challengeCheck = checkLoginChallenge({
                challenge: expectedChallenge,
                route: "ecdsaLogin",
            });
            if (!challengeCheck.accepted) {
                return status(404, challengeCheck.reason);
            }

            // Rebuild the message that have been signed
            const message = `I want to connect to Frak and I accept the CGU.\n Verification code:${expectedChallenge}`;

            // Verify the message signature
            const isValidSignature = await verifyMessage(viemClient, {
                signature,
                message,
                address: wallet,
            });
            if (!isValidSignature) {
                return status(404, "Invalid signature");
            }

            const authenticatorId = `ecdsa-${wallet}` as const;

            // Get the wallet address
            const walletAddress =
                await AuthContext.services.webAuthN.getEcdsaWalletAddress({
                    ecdsaAddress: wallet,
                });

            // Create the token and set the cookie
            const token = await JwtContext.wallet.sign({
                type: "ecdsa",
                address: walletAddress,
                authenticatorId,
                publicKey: wallet,
                sub: walletAddress,
                transports: undefined,
            });

            const sdkJwt =
                await OrchestrationContext.orchestrators.walletSession.mintSdkJwt(
                    {
                        wallet: walletAddress,
                        additionalData: { demoPkey },
                    }
                );

            await OrchestrationContext.orchestrators.identity.linkWalletToFingerprint(
                {
                    walletAddress,
                    clientId: headers["x-frak-client-id"],
                    merchantId,
                    proof,
                }
            );

            return {
                token,
                type: "ecdsa",
                address: walletAddress,
                authenticatorId,
                publicKey: wallet,
                sdkJwt,
                transports: undefined,
            };
        },
        {
            body: t.Object({
                expectedChallenge: t.String(),
                wallet: t.Address(),
                signature: t.Hex(),
                demoPkey: t.Optional(t.Hex()),
                merchantId: t.Optional(t.String({ format: "uuid" })),
                // `frak-sso-v1` identity proof (see IdentityOrchestrator);
                // gates the anonymous_fingerprint merge, never required.
                proof: t.Optional(t.String()),
            }),
            response: {
                404: t.String(),
                200: WalletAuthResponseDto,
            },
        }
    )
    .post(
        "/login",
        async ({
            headers,
            body: {
                authenticatorResponse: rawAuthenticatorResponse,
                expectedChallenge,
                merchantId,
                proof,
            },
        }) => {
            // Bound the replay window before the signature check: the
            // challenge is signed into the assertion's clientDataJSON, so a
            // captured assertion cannot be re-dated onto a live hour slot.
            const challengeCheck = checkLoginChallenge({
                challenge: expectedChallenge,
                route: "login",
            });
            if (!challengeCheck.accepted) {
                return status(404, challengeCheck.reason);
            }

            // Check if that's a valid webauthn signature
            const verificationnResult =
                await AuthContext.services.webAuthN.isValidSignature({
                    compressedSignature: rawAuthenticatorResponse,
                    challenge: expectedChallenge,
                });
            if (!verificationnResult) {
                return status(404, "Invalid signature");
            }
            const { authenticatorId, publicKey, transports } =
                verificationnResult;

            const session =
                await OrchestrationContext.orchestrators.walletSession.sessionForVerifiedCredential(
                    {
                        credentialId: authenticatorId,
                        publicKey,
                        transports,
                    }
                );

            await OrchestrationContext.orchestrators.identity.linkWalletToFingerprint(
                {
                    walletAddress: session.address,
                    clientId: headers["x-frak-client-id"],
                    merchantId,
                    proof,
                }
            );

            return session;
        },
        {
            body: t.Object({
                expectedChallenge: t.Hex(),
                authenticatorResponse: t.String(),
                merchantId: t.Optional(t.String({ format: "uuid" })),
                // `frak-sso-v1` identity proof (see IdentityOrchestrator);
                // gates the anonymous_fingerprint merge, never required.
                proof: t.Optional(t.String()),
            }),
            response: {
                404: t.String(),
                200: WalletAuthResponseDto,
            },
        }
    );
