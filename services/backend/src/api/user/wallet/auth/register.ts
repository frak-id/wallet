import { log } from "@backend-infrastructure";
import { t } from "@backend-utils";
import { WebAuthN } from "@frak-labs/app-essentials";
import {
    type RegistrationResponseJSON,
    verifyRegistrationResponse,
} from "@simplewebauthn/server";
import {
    cose,
    decodeCredentialPublicKey,
} from "@simplewebauthn/server/helpers";
import { Elysia, getSchemaValidator, status } from "elysia";
import type { PublicKeyCredential } from "ox/WebAuthnP256";
import { bytesToBigInt, type Hex, hexToBigInt } from "viem";
import { AuthContext, WalletAuthResponseDto } from "../../../../domain/auth";
import { OrchestrationContext } from "../../../../orchestration/context";
import { FrakClientIdHeaderSchema } from "../../../schemas";

// Format checks are intentionally lenient: invalid values are silently
// dropped at the handler level so a stray React event or unexpected encoding
// can never block a registration once the device passkey has been created.
const EmailType = t.String({ format: "email", maxLength: 320 });
const MerchantIdType = t.String({ format: "uuid", maxLength: 64 });

const emailValidator = getSchemaValidator(EmailType, {
    modules: t.Module({}),
});
const merchantIdValidator = getSchemaValidator(MerchantIdType, {
    modules: t.Module({}),
});

function sanitiseInputs(
    email?: string,
    merchantId?: string
): { email?: string; merchantId?: string } {
    const emailResult = email ? emailValidator.safeParse(email) : null;
    const merchantIdResult = merchantId
        ? merchantIdValidator.safeParse(merchantId)
        : null;

    if (emailResult && emailResult.data === null) {
        log.warn(
            { email, error: emailResult.error },
            "Dropping invalid email at registration; proceeding without it"
        );
    }
    if (merchantIdResult && merchantIdResult.data === null) {
        log.warn(
            { merchantId, error: merchantIdResult.error },
            "Dropping invalid merchantId at registration; proceeding without identity link"
        );
    }

    return {
        email: emailResult?.data ?? undefined,
        merchantId: merchantIdResult?.data ?? undefined,
    };
}

/** Compared as numbers: clients send the coordinates without zero padding. */
function isCredentialKey(
    credentialPublicKey: Uint8Array<ArrayBuffer>,
    { x, y }: { x: Hex; y: Hex }
): boolean {
    const key = decodeCredentialPublicKey(credentialPublicKey);
    if (!cose.isCOSEPublicKeyEC2(key)) return false;
    const keyX = key.get(cose.COSEKEYS.x);
    const keyY = key.get(cose.COSEKEYS.y);
    return (
        !!keyX &&
        !!keyY &&
        bytesToBigInt(keyX) === hexToBigInt(x) &&
        bytesToBigInt(keyY) === hexToBigInt(y)
    );
}

export const registerRoutes = new Elysia()
    .guard({
        headers: FrakClientIdHeaderSchema,
    })
    .post(
        "/register",
        async ({
            headers,
            body: {
                id,
                publicKey,
                raw: rawRegistrationResponse,
                userAgent,
                merchantId,
                email,
                proof,
            },
        }) => {
            const registrationResponse =
                AuthContext.services.webAuthN.parseCompressedResponse<PublicKeyCredential>(
                    rawRegistrationResponse
                );

            const verification = await verifyRegistrationResponse({
                response:
                    registrationResponse as unknown as RegistrationResponseJSON,
                expectedChallenge: () => true,
                expectedRPID: WebAuthN.rpAllowedIds,
                expectedOrigin: WebAuthN.rpAllowedOrigins,
            });
            if (
                !verification.verified ||
                verification.registrationInfo.credential.id !== id ||
                !isCredentialKey(
                    verification.registrationInfo.credential.publicKey,
                    publicKey
                )
            ) {
                log.error(
                    {
                        verification,
                    },
                    "Registration of a new authenticator failed"
                );
                return status(400, "Registration failed");
            }

            const { credential, credentialDeviceType, credentialBackedUp } =
                verification.registrationInfo;

            const { email: cleanEmail, merchantId: cleanMerchantId } =
                sanitiseInputs(email, merchantId);

            const walletAddress =
                await AuthContext.services.webAuthN.getWalletAddress({
                    authenticatorId: id,
                    pubKey: publicKey,
                });

            const created =
                await AuthContext.repositories.authenticator.createAuthenticator(
                    {
                        _id: id,
                        smartWalletAddress: walletAddress,
                        userAgent,
                        credentialPublicKey: Buffer.from(
                            credential.publicKey
                        ).toString("base64"),
                        counter: credential.counter,
                        credentialDeviceType,
                        credentialBackedUp,
                        publicKey,
                        transports: credential.transports,
                    }
                );

            // Sessions on an existing credential go through `/login`
            if (!created) {
                log.warn(
                    { credentialId: id },
                    "Registration of an already registered credential"
                );
                return status(409, "Credential already registered");
            }

            const session =
                await OrchestrationContext.orchestrators.walletSession.sessionForVerifiedCredential(
                    {
                        credentialId: id,
                        publicKey,
                        transports: credential.transports,
                        fallbackWallet: walletAddress,
                    }
                );

            await OrchestrationContext.orchestrators.identity.linkWalletToFingerprint(
                {
                    walletAddress: session.address,
                    clientId: headers["x-frak-client-id"],
                    merchantId: cleanMerchantId,
                    email: cleanEmail,
                    proof,
                }
            );

            return session;
        },
        {
            body: t.Object({
                id: t.String(),
                publicKey: t.Object({
                    x: t.Hex(),
                    y: t.Hex(),
                    prefix: t.Number(),
                }),
                raw: t.String(),
                userAgent: t.String(),
                setSessionCookie: t.Optional(t.Boolean()),
                merchantId: t.Optional(t.String()),
                email: t.Optional(t.String()),
                // `frak-sso-v1` identity proof (see IdentityOrchestrator);
                // gates the anonymous_fingerprint merge, never required.
                proof: t.Optional(t.String()),
            }),
            response: {
                400: t.String(),
                409: t.String(),
                200: WalletAuthResponseDto,
            },
        }
    );
