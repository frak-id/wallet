/** @jsxImportSource react */
import { renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    test,
} from "@/tests/vitest-fixtures";
import { useRegister } from "./useRegister";

type AuthState = {
    pendingRegistration: unknown;
    setPendingRegistration: ReturnType<typeof vi.fn>;
    ssoContext?: { proof?: string } | null;
    setSsoContext: ReturnType<typeof vi.fn>;
};
let authState: AuthState;
const { mockLogin } = vi.hoisted(() => ({ mockLogin: vi.fn() }));

vi.mock("@frak-labs/wallet-shared", async (importOriginal) => {
    const original =
        await importOriginal<typeof import("@frak-labs/wallet-shared")>();
    return {
        ...original,
        authenticatedWalletApi: {
            auth: {
                register: {
                    post: vi.fn(),
                },
            },
        },
        getRegisterOptions: vi.fn(() => ({
            name: "Frak Wallet",
            challenge: new Uint8Array([1, 2, 3, 4]),
        })),
        getTauriCreateFn: vi.fn(() => undefined),
        addLastAuthentication: vi.fn(),
        recoveryHintStorage: { set: vi.fn() },
        authenticationStore: {
            getState: vi.fn(() => authState),
        },
        sessionStore: {
            getState: vi.fn(() => ({
                setSession: vi.fn(),
                setSdkSession: vi.fn(),
            })),
        },
        identifyAuthenticatedUser: vi.fn(),
        trackEvent: vi.fn(),
        useLogin: () => ({ login: mockLogin }),
    };
});

vi.mock("ox", () => ({
    WebAuthnP256: {
        createCredential: vi.fn(),
    },
}));

vi.mock("@/module/authentication/hook/usePreviousAuthenticators", () => ({
    usePreviousAuthenticators: vi.fn(() => ({
        data: undefined,
        isLoading: false,
    })),
}));

describe("useRegister", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        authState = {
            pendingRegistration: null,
            setPendingRegistration: vi.fn(),
            ssoContext: null,
            setSsoContext: vi.fn(),
        };
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test("should register successfully and store session", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, addLastAuthentication, sessionStore } =
            await import("@frak-labs/wallet-shared");

        const mockCredential = {
            id: "credential-id",
            publicKey: { x: 123n, y: 456n, prefix: 4 },
            raw: { id: "raw-id", type: "public-key" },
        };

        const mockSession = {
            address: "0x1234567890123456789012345678901234567890",
            authenticatorId: "auth-id",
            publicKey: { x: "0x1234", y: "0x5678" },
        };

        const setSession = vi.fn();
        const setSdkSession = vi.fn();

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue(
            mockCredential as any
        );
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { ...mockSession, token: "jwt-token", sdkJwt: "sdk-jwt" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession,
            setSdkSession,
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(addLastAuthentication).toHaveBeenCalled();
        expect(setSession).toHaveBeenCalled();
        expect(setSdkSession).toHaveBeenCalledWith("sdk-jwt");
    });

    test("should identify the authenticated user on success", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const {
            authenticatedWalletApi,
            identifyAuthenticatedUser,
            sessionStore,
        } = await import("@frak-labs/wallet-shared");

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(identifyAuthenticatedUser).toHaveBeenCalledWith(
            expect.objectContaining({ address: "0x123" })
        );
    });

    test("should exclude previous authenticators", async ({ queryWrapper }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );
        const { usePreviousAuthenticators } = await import(
            "@/module/authentication/hook/usePreviousAuthenticators"
        );

        const previousAuthenticators = [
            { authenticatorId: "prev-auth-1" },
            { authenticatorId: "prev-auth-2" },
        ];

        vi.mocked(usePreviousAuthenticators).mockReturnValue({
            data: previousAuthenticators,
            isLoading: false,
        } as any);

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(WebAuthnP256.createCredential).toHaveBeenCalledWith(
            expect.objectContaining({
                excludeCredentialIds: ["prev-auth-1", "prev-auth-2"],
            })
        );
    });

    test("should handle WebAuthn credential creation failure", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");

        vi.mocked(WebAuthnP256.createCredential).mockRejectedValue(
            new Error("User cancelled")
        );

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await expect(result.current.register()).rejects.toThrow(
            "User cancelled"
        );

        await waitFor(() => {
            expect(result.current.isError).toBe(true);
        });
    });

    test("a failed register nobody awaits leaves no unhandled rejection", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        vi.mocked(WebAuthnP256.createCredential).mockRejectedValue(
            new Error("User cancelled")
        );
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });
        result.current.register();
        await waitFor(() => {
            expect(result.current.isError).toBe(true);
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
        process.off("unhandledRejection", unhandled);

        expect(unhandled).not.toHaveBeenCalled();
    });

    test("should handle API registration failure", async ({ queryWrapper }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: null,
            error: new Error("Registration failed on server"),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await expect(result.current.register()).rejects.toThrow();

        await waitFor(() => {
            expect(result.current.isError).toBe(true);
        });
    });

    test("should accept custom mutation options", async ({ queryWrapper }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const onSuccess = vi.fn();

        const { result } = renderHook(() => useRegister({ onSuccess }), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(onSuccess).toHaveBeenCalled();
    });

    test("should persist pending registration before the backend POST", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: { id: "raw-id", type: "public-key" },
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const callOrder: string[] = [];
        authState.setPendingRegistration.mockImplementation((value) => {
            callOrder.push(value === null ? "clear" : "put");
        });
        vi.mocked(authenticatedWalletApi.auth.register.post).mockImplementation(
            async () => {
                callOrder.push("post");
                return {
                    data: { address: "0x123", token: "token", sdkJwt: "sdk" },
                    error: null,
                } as any;
            }
        );

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register({ email: "user@example.com" });

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(callOrder).toEqual(["put", "post", "clear"]);
        expect(authState.setPendingRegistration).toHaveBeenCalledWith(
            expect.objectContaining({
                credentialId: "cred-id",
                email: "user@example.com",
            })
        );
        expect(authState.setPendingRegistration).toHaveBeenLastCalledWith(null);
    });

    test("should reuse the persisted credential and skip the ceremony", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );

        authState.pendingRegistration = {
            credentialId: "cred-id",
            publicKey: { x: "0x1", y: "0x2", prefix: 4 },
            rawEncoded: "base64-raw",
            email: "pending@example.com",
            userAgent: "test-ua",
            createdAt: Date.now(),
        };
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(WebAuthnP256.createCredential).not.toHaveBeenCalled();
        expect(authenticatedWalletApi.auth.register.post).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "cred-id",
                email: "pending@example.com",
                raw: "base64-raw",
            })
        );
        expect(authState.setPendingRegistration).toHaveBeenCalledWith(null);
    });

    test("should keep the pending record when the backend submit is transient", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: null,
            error: { status: 503, value: "Backend down" },
        } as any);

        const { result } = renderHook(() => useRegister({ retry: false }), {
            wrapper: queryWrapper.wrapper,
        });

        await expect(result.current.register()).rejects.toThrow();

        expect(authState.setPendingRegistration).toHaveBeenCalledWith(
            expect.objectContaining({ credentialId: "cred-id" })
        );
        expect(authState.setPendingRegistration).not.toHaveBeenCalledWith(null);
    });

    test("should drop the pending record when the backend rejects with 4xx", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: null,
            error: { status: 400, value: "Registration failed" },
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await expect(result.current.register()).rejects.toThrow();

        expect(authState.setPendingRegistration).toHaveBeenCalledWith(
            expect.objectContaining({ credentialId: "cred-id" })
        );
        expect(authState.setPendingRegistration).toHaveBeenLastCalledWith(null);
        expect(mockLogin).not.toHaveBeenCalled();
    });

    describe("when the passkey was saved by an earlier attempt", () => {
        const conflict = {
            status: 409,
            value: "Credential already registered",
        };

        beforeEach(async () => {
            const { authenticatedWalletApi } = await import(
                "@frak-labs/wallet-shared"
            );
            authState.pendingRegistration = {
                credentialId: "cred-id",
                publicKey: { x: "0x1", y: "0x2", prefix: 4 },
                rawEncoded: "base64-raw",
                userAgent: "test-ua",
                createdAt: Date.now(),
            };
            vi.mocked(
                authenticatedWalletApi.auth.register.post
            ).mockResolvedValue({ data: null, error: conflict } as any);
        });

        test("should log in with that passkey", async ({ queryWrapper }) => {
            const session = { address: "0x123", token: "token" };
            mockLogin.mockResolvedValue(session);

            const { result } = renderHook(() => useRegister(), {
                wrapper: queryWrapper.wrapper,
            });

            await expect(result.current.register()).resolves.toEqual(session);

            expect(mockLogin).toHaveBeenCalledWith({
                allowedCredentialIds: ["cred-id"],
            });
            expect(authState.setPendingRegistration).toHaveBeenLastCalledWith(
                null
            );
        });

        test("should surface the 409 when the login is cancelled", async ({
            queryWrapper,
        }) => {
            mockLogin.mockRejectedValue(new Error("User cancelled"));

            const { result } = renderHook(() => useRegister(), {
                wrapper: queryWrapper.wrapper,
            });

            await expect(result.current.register()).rejects.toEqual(conflict);
        });
    });

    test("should drop non-string args before persisting", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register({
            email: { fakeReactEvent: true } as unknown as string,
        });

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(authState.setPendingRegistration).toHaveBeenCalledWith(
            expect.objectContaining({ email: undefined })
        );
        expect(authenticatedWalletApi.auth.register.post).toHaveBeenCalledWith(
            expect.objectContaining({
                email: undefined,
                merchantId: undefined,
            })
        );
    });

    test("sends the ssoContext proof in the register body and clears it on success", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );

        authState.ssoContext = {
            proof: "frak-sso-v1.deadbeef",
        };

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(authenticatedWalletApi.auth.register.post).toHaveBeenCalledWith(
            expect.objectContaining({ proof: "frak-sso-v1.deadbeef" })
        );
        expect(authState.setSsoContext).toHaveBeenCalledWith({
            proof: undefined,
        });
    });

    test("omits the proof and skips clearing when ssoContext has none (old-binary / non-SSO path)", async ({
        queryWrapper,
    }) => {
        const { WebAuthnP256 } = await import("ox");
        const { authenticatedWalletApi, sessionStore } = await import(
            "@frak-labs/wallet-shared"
        );

        vi.mocked(WebAuthnP256.createCredential).mockResolvedValue({
            id: "cred-id",
            publicKey: { x: 1n, y: 2n, prefix: 4 },
            raw: {},
        } as any);
        vi.mocked(authenticatedWalletApi.auth.register.post).mockResolvedValue({
            data: { address: "0x123", token: "token", sdkJwt: "sdk" },
            error: null,
        } as any);
        vi.mocked(sessionStore.getState).mockReturnValue({
            setSession: vi.fn(),
            setSdkSession: vi.fn(),
        } as any);

        const { result } = renderHook(() => useRegister(), {
            wrapper: queryWrapper.wrapper,
        });

        await result.current.register();

        await waitFor(() => {
            expect(result.current.isSuccess).toBe(true);
        });

        expect(authenticatedWalletApi.auth.register.post).toHaveBeenCalledWith(
            expect.objectContaining({ proof: undefined })
        );
        expect(authState.setSsoContext).not.toHaveBeenCalled();
    });
});
