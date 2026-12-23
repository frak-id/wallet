import type {
    Flow,
    PendingRegistration,
    Session,
} from "@frak-labs/wallet-shared";
import {
    addLastAuthentication,
    authenticatedWalletApi,
    authenticationStore,
    authKey,
    extractAuthError,
    getErrorStatus,
    getRegisterOptions,
    getTauriCreateFn,
    identifyAuthenticatedUser,
    isPermanentHttpError,
    isReportableWebauthnError,
    recordError,
    recoveryHintStorage,
    sessionStore,
    startFlow,
    transientRetry,
    transientRetryDelay,
    useLogin,
    webauthnErrorContext,
} from "@frak-labs/wallet-shared";
import type { UseMutationOptions } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";
import { WebAuthnP256 } from "ox";
import { useCallback } from "react";
import { toHex } from "viem";
import { usePreviousAuthenticators } from "@/module/authentication/hook/usePreviousAuthenticators";

type UseRegisterArgs = {
    email?: string;
    // biome-ignore lint/suspicious/noConfusingVoidType: required for optional mutation arguments
} | void;

type RegisterContext = { flow: Flow };

export function useRegister(
    options?: UseMutationOptions<Session, Error, UseRegisterArgs>
) {
    const { data: previousAuthenticators } = usePreviousAuthenticators();
    const { login } = useLogin();

    const {
        isPending: isRegisterInProgress,
        isSuccess,
        isError,
        error,
        mutateAsync,
    } = useMutation<Session, Error, UseRegisterArgs, RegisterContext>({
        retry: transientRetry,
        retryDelay: transientRetryDelay,
        ...options,
        mutationKey: authKey.register,
        mutationFn: async (args?: UseRegisterArgs) => {
            const email = asString(args?.email);
            // Both are SSO-only and `/sso` is their only writer, so they are
            // read straight from the store rather than threaded through every
            // caller. Read fresh at submit time rather than persisted onto
            // `pendingRegistration`: `ssoContext` is in-memory, so a retry
            // that survives a reload has no proof to send anyway, and a stale
            // merchantId without its proof would just be dropped by the
            // backend's `clientId && merchantId && proof` gate.
            const { merchantId: ssoMerchantId, proof } =
                authenticationStore.getState().ssoContext ?? {};
            const merchantId = asString(ssoMerchantId);

            // Reuse the persisted credential if a previous attempt got past
            // the WebAuthn ceremony — keeps biometrics from prompting twice
            // after a backend submit failure.
            const pending = await getOrCreatePendingRegistration({
                email,
                excludeCredentialIds: previousAuthenticators?.map(
                    (cred) => cred.authenticatorId
                ),
            });

            const { data, error: apiError } =
                await authenticatedWalletApi.auth.register.post({
                    id: pending.credentialId,
                    userAgent: pending.userAgent,
                    publicKey: pending.publicKey,
                    raw: pending.rawEncoded,
                    merchantId,
                    email: email ?? pending.email,
                    proof,
                });
            if (apiError) {
                if (isPermanentHttpError(apiError)) {
                    // 4xx will never succeed on retry — drop the pending so
                    // the user can start a fresh ceremony rather than
                    // replaying the broken submit.
                    authenticationStore.getState().setPendingRegistration(null);
                }
                // An earlier attempt saved this passkey but failed before its
                // session got here. If the login fails too, surface the 409:
                // the UI then offers "Log in" instead of a new passkey.
                if (getErrorStatus(apiError) === 409) {
                    return login({
                        allowedCredentialIds: [pending.credentialId],
                    }).catch(() => {
                        throw apiError;
                    });
                }
                throw apiError;
            }

            authenticationStore.getState().setPendingRegistration(null);

            // Single-use: clear immediately after the backend consumes it so
            // it can't be replayed by a later login/register call within the
            // same wallet session.
            if (proof) {
                authenticationStore.getState().setSsoContext({
                    ...authenticationStore.getState().ssoContext,
                    proof: undefined,
                });
            }

            const { token, sdkJwt, ...authentication } = data;
            const session = { ...authentication, token } as Session;

            await addLastAuthentication(session);

            // Persist a tiny uninstall-resilient hint so the next fresh
            // install can resume from the login flow. No-op outside Tauri.
            await recoveryHintStorage.set({
                lastAuthenticatorId: session.authenticatorId,
                lastWallet: session.address,
                lastLoginAt: Date.now(),
            });

            sessionStore.getState().setSession(session);
            sessionStore.getState().setSdkSession(sdkJwt);

            return session;
        },
        onMutate: (vars, mutationCtx) => {
            const flow = startFlow("auth_register");
            options?.onMutate?.(vars, mutationCtx);
            return { flow };
        },
        onSuccess: (session, vars, ctx, mutationCtx) => {
            identifyAuthenticatedUser(session);
            ctx?.flow.end("succeeded");
            options?.onSuccess?.(session, vars, ctx, mutationCtx);
        },
        onError: (err, vars, ctx, mutationCtx) => {
            const { reason, error_type } = extractAuthError(err);
            const webauthn = webauthnErrorContext(err);
            if (isReportableWebauthnError(err)) {
                recordError(err, {
                    source: "registration",
                    context: {
                        merchant:
                            authenticationStore.getState().ssoContext
                                ?.merchantId,
                        ...webauthn,
                    },
                });
            }
            ctx?.flow.end("failed", {
                operation: "register",
                error_type,
                error_message: reason,
                ...webauthn,
            });
            options?.onError?.(err, vars, ctx, mutationCtx);
        },
    });

    // onError already reports the failure: callers that don't await must not re-surface it as unhandled.
    const register = useCallback(
        (args: UseRegisterArgs) => {
            const promise = mutateAsync(args);
            promise.catch(() => {});
            return promise;
        },
        [mutateAsync]
    );

    return {
        isRegisterInProgress,
        isSuccess,
        isError,
        error,
        register,
    };
}

const asString = (value: unknown): string | undefined =>
    typeof value === "string" && value.length > 0 ? value : undefined;

async function getOrCreatePendingRegistration(args: {
    email?: string;
    excludeCredentialIds?: string[];
}): Promise<PendingRegistration> {
    const existing = authenticationStore.getState().pendingRegistration;
    if (existing) return existing;

    const tauriCreateFn = getTauriCreateFn();
    const { id, publicKey, raw } = await WebAuthnP256.createCredential({
        ...getRegisterOptions(),
        excludeCredentialIds: args.excludeCredentialIds,
        ...(tauriCreateFn && { createFn: tauriCreateFn }),
    });

    const pending: PendingRegistration = {
        credentialId: id,
        publicKey: {
            x: toHex(publicKey.x),
            y: toHex(publicKey.y),
            prefix: publicKey.prefix,
        },
        rawEncoded: btoa(JSON.stringify(raw)),
        email: args.email,
        userAgent: navigator.userAgent,
        createdAt: Date.now(),
    };

    // Persist BEFORE the backend call so a failure there can be retried
    // without re-prompting biometrics.
    authenticationStore.getState().setPendingRegistration(pending);
    return pending;
}
