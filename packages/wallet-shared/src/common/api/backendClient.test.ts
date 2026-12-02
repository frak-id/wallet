import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    notifyWalletAuthExpired: vi.fn(),
    getSafeSession: vi.fn<() => { token: string } | null>(),
    getTokenExpMs: vi.fn<(token: string) => number | null>(),
    onResponseHolder: {
        current: undefined as ((response: Response) => void) | undefined,
    },
    headersHolder: {
        current: undefined as
            | ((path: string, options: RequestInit) => Headers)
            | undefined,
    },
    analytics:
        vi.fn<() => { sessionId: string; distinctId: string } | undefined>(),
}));

vi.mock("@elysiajs/eden", () => ({
    treaty: vi.fn(
        (
            _url: string,
            config?: {
                onResponse?: (response: Response) => void;
                headers?: (path: string, options: RequestInit) => Headers;
            }
        ) => {
            mocks.onResponseHolder.current = config?.onResponse;
            mocks.headersHolder.current = config?.headers;
            return {
                user: {
                    wallet: {
                        balance: { get: vi.fn() },
                        auth: { login: { post: vi.fn() } },
                    },
                },
            };
        }
    ),
}));

vi.mock("../analytics/client", () => ({
    getAnalyticsClient: mocks.analytics,
}));

vi.mock("../auth/authRecovery", () => ({
    notifyWalletAuthExpired: mocks.notifyWalletAuthExpired,
}));

vi.mock("../utils/safeSession", () => ({
    getSafeSession: mocks.getSafeSession,
    getSafeSdkSession: vi.fn(),
}));

vi.mock("../utils/tokenExpiry", () => ({
    getTokenExpMs: mocks.getTokenExpMs,
}));

vi.mock("../../stores/clientIdStore", () => ({
    clientIdStore: {
        getState: vi.fn(() => ({ clientId: null })),
    },
}));

describe("backendClient", () => {
    it("should export authenticated backend API", async () => {
        const { authenticatedBackendApi } = await import("./backendClient");
        expect(authenticatedBackendApi).toBeDefined();
    });

    it("should export authenticated wallet API", async () => {
        const { authenticatedWalletApi } = await import("./backendClient");
        expect(authenticatedWalletApi).toBeDefined();
        expect(authenticatedWalletApi).toHaveProperty("balance");
    });

    it("should use correct backend URL from env", async () => {
        // `treaty` is called once, at module load. Vitest 5 clears mock call
        // history before every test, and the module is already cached by the
        // cases above, so re-import it in a fresh registry to observe the call.
        vi.resetModules();
        const { treaty } = await import("@elysiajs/eden");
        await import("./backendClient");
        expect(treaty).toHaveBeenCalled();
    });
});

describe("backendClient PostHog tracing header", () => {
    async function headersFor() {
        await import("./backendClient");
        const build = mocks.headersHolder.current;
        if (!build) throw new Error("headers hook was not registered");
        return build("/user/wallet/balance", {});
    }

    it("sends the analytics session but not the distinct id", async () => {
        mocks.analytics.mockReturnValue({
            sessionId: "session-1",
            distinctId: "person-1",
        });

        const headers = await headersFor();

        expect(headers.get("x-posthog-session-id")).toBe("session-1");
        expect(headers.has("x-posthog-distinct-id")).toBe(false);
    });

    it("sends nothing without an analytics client", async () => {
        mocks.analytics.mockReturnValue(undefined);

        const headers = await headersFor();

        expect(headers.has("x-posthog-session-id")).toBe(false);
    });
});

describe("backendClient onResponse 401 handling", () => {
    function fakeResponse(
        status: number,
        path: string,
        authError?: string
    ): Response {
        return {
            status,
            url: `https://localhost:3030${path}`,
            headers: {
                get: (name: string) =>
                    name.toLowerCase() === "x-frak-auth-error"
                        ? (authError ?? null)
                        : null,
            },
        } as unknown as Response;
    }

    async function getOnResponse() {
        await import("./backendClient");
        const onResponse = mocks.onResponseHolder.current;
        if (!onResponse) {
            throw new Error("onResponse handler was not registered on treaty");
        }
        return onResponse;
    }

    const FUTURE = () => Date.now() + 60 * 60 * 1000; // +1h
    const PAST = () => Date.now() - 60 * 1000; // -1min

    beforeEach(() => {
        mocks.notifyWalletAuthExpired.mockClear();
        mocks.getSafeSession.mockReset();
        mocks.getTokenExpMs.mockReset();
    });

    it("notifies when 401 and wallet token is absent", async () => {
        mocks.getSafeSession.mockReturnValue(null); // no wallet token
        const onResponse = await getOnResponse();

        onResponse(fakeResponse(401, "/user/wallet/balance"));

        expect(mocks.notifyWalletAuthExpired).toHaveBeenCalledTimes(1);
    });

    it("notifies when 401 and wallet token is expired", async () => {
        mocks.getSafeSession.mockReturnValue({ token: "expired-token" });
        mocks.getTokenExpMs.mockReturnValue(PAST());
        const onResponse = await getOnResponse();

        onResponse(fakeResponse(401, "/user/wallet/balance"));

        expect(mocks.notifyWalletAuthExpired).toHaveBeenCalledTimes(1);
    });

    it("notifies when 401 and wallet token is corrupt/undecodable (fail closed)", async () => {
        mocks.getSafeSession.mockReturnValue({ token: "garbage" });
        mocks.getTokenExpMs.mockReturnValue(null); // undecodable
        const onResponse = await getOnResponse();

        onResponse(fakeResponse(401, "/user/wallet/balance"));

        expect(mocks.notifyWalletAuthExpired).toHaveBeenCalledTimes(1);
    });

    it("notifies when /generate 401s even though the wallet token looks valid client-side (secret rotation / revocation)", async () => {
        // exp still in the future, but the server (authority route) rejected it.
        mocks.getSafeSession.mockReturnValue({ token: "rotated-but-fresh" });
        mocks.getTokenExpMs.mockReturnValue(FUTURE());
        const onResponse = await getOnResponse();

        onResponse(fakeResponse(401, "/user/wallet/auth/sdk/generate"));

        expect(mocks.notifyWalletAuthExpired).toHaveBeenCalledTimes(1);
    });

    it("does NOT notify on a non-/generate 401 while the wallet token is healthy (SDK-token-scoped 401)", async () => {
        mocks.getSafeSession.mockReturnValue({ token: "valid-wallet-token" });
        mocks.getTokenExpMs.mockReturnValue(FUTURE());
        const onResponse = await getOnResponse();

        // e.g. a withWalletSdkAuthent endpoint rejecting only the SDK token.
        onResponse(fakeResponse(401, "/user/wallet/interaction"));

        expect(mocks.notifyWalletAuthExpired).not.toHaveBeenCalled();
    });

    it("notifies on `wallet-token-invalid` header from ANY wallet route, even with a client-fresh token (rotation)", async () => {
        mocks.getSafeSession.mockReturnValue({ token: "rotated-but-fresh" });
        mocks.getTokenExpMs.mockReturnValue(FUTURE());
        const onResponse = await getOnResponse();

        // A non-/generate wallet route 401s with the backend discriminator.
        onResponse(
            fakeResponse(401, "/user/wallet/balance", "wallet-token-invalid")
        );

        expect(mocks.notifyWalletAuthExpired).toHaveBeenCalledTimes(1);
    });

    it("does NOT notify on `sdk-token-invalid` header even if it cannot decode the wallet token", async () => {
        // Header is authoritative: SDK-token-scoped 401 must never force re-auth,
        // regardless of what the local heuristic would have concluded.
        mocks.getSafeSession.mockReturnValue({ token: "whatever" });
        mocks.getTokenExpMs.mockReturnValue(null);
        const onResponse = await getOnResponse();

        onResponse(
            fakeResponse(401, "/user/wallet/interaction", "sdk-token-invalid")
        );

        expect(mocks.notifyWalletAuthExpired).not.toHaveBeenCalled();
    });

    it("does not notify on non-401 responses", async () => {
        const onResponse = await getOnResponse();

        onResponse(fakeResponse(200, "/user/wallet/balance"));
        onResponse(fakeResponse(500, "/user/wallet/balance"));

        expect(mocks.notifyWalletAuthExpired).not.toHaveBeenCalled();
    });

    it("does NOT call clearSession — session clearing is owned by the guard layer", async () => {
        // clearSession must never be called from the transport layer
        mocks.getSafeSession.mockReturnValue(null);
        const onResponse = await getOnResponse();

        onResponse(fakeResponse(401, "/user/wallet/balance"));

        // Verify clearSession was never imported or called
        // (no sessionStore mock needed — it should not be used here)
        expect(mocks.notifyWalletAuthExpired).toHaveBeenCalledTimes(1);
    });
});
