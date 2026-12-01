import type { Address, Hex } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "../../types/Session";

const fakePostHog = await vi.hoisted(
    () => import("../../test/fakePostHogClient")
);
vi.mock("@frak-labs/core-sdk", fakePostHog.mockCoreSdk);
const created = fakePostHog.createdClients;
const { crashlyticsMock } = vi.hoisted(() => ({
    crashlyticsMock: { setUserId: vi.fn(), setKey: vi.fn() },
}));

vi.mock("./crashlytics", () => ({ crashlytics: crashlyticsMock }));

const INSTALL_KEY = "frak_analytics_install_id";
const WALLET_A = "0x1111111111111111111111111111111111111111" as Address;
const WALLET_B = "0x2222222222222222222222222222222222222222" as Address;

function session(address: Address): Session {
    return {
        type: "webauthn",
        address,
        publicKey: { x: "0xabc" as Hex, y: "0xdef" as Hex },
        authenticatorId: "auth-id",
        token: "token",
    };
}

function sdkToken(claims: Record<string, unknown>): string {
    const payload = btoa(JSON.stringify(claims))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    return `e30.${payload}.sig`;
}

/** An SDK JWT for `address`; without `identityGroupId` it is a pre-claim token. */
function sdkSession(address: Address, identityGroupId?: string) {
    return {
        token: sdkToken({ address, scopes: ["interaction"], identityGroupId }),
        expires: Date.now() + 60_000,
    };
}

async function load() {
    vi.resetModules();
    const identity = await import("./identity");
    const client = await import("./client");
    const { resolveAnonymousId } = await import("./anonymousId");
    const { sessionStore } = await import("../../stores/sessionStore");
    return { ...identity, ...client, resolveAnonymousId, sessionStore };
}

async function start(surface: "wallet" | "listener" = "wallet") {
    const loaded = await load();
    loaded.startAnalyticsClient(surface);
    loaded.startIdentity();
    return { ...loaded, client: created[0] };
}

describe("analytics identity", () => {
    fakePostHog.usePostHogStage();

    beforeEach(() => {
        window.localStorage.clear();
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("install id", () => {
        it("mints an id once and persists it under the storage key", async () => {
            const { resolveAnonymousId } = await load();
            const id = resolveAnonymousId();
            expect(id).toMatch(/.+/);
            expect(resolveAnonymousId()).toBe(id);
            expect(window.localStorage.getItem(INSTALL_KEY)).toBe(id);
        });

        it("reuses the persisted id across page loads", async () => {
            window.localStorage.setItem(INSTALL_KEY, "stored-install");
            const { resolveAnonymousId } = await load();
            expect(resolveAnonymousId()).toBe("stored-install");
        });

        it("stays stable in memory when storage throws", async () => {
            vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
                throw new Error("blocked");
            });
            vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
                throw new Error("blocked");
            });
            const { resolveAnonymousId } = await load();
            const id = resolveAnonymousId();
            expect(id).toMatch(/.+/);
            expect(resolveAnonymousId()).toBe(id);
        });
    });

    describe("identify", () => {
        it("identifies the SDK JWT's identity group, with the wallet on the person", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));

            expect(client.identify).toHaveBeenCalledWith("group-a", {
                wallet: WALLET_A,
                session_type: "webauthn",
                isTauri: false,
                platform: "web",
            });
            expect(client.register).toHaveBeenCalledWith({ wallet: WALLET_A });
            expect(crashlyticsMock.setUserId).toHaveBeenCalledWith(WALLET_A);
        });

        it("stays anonymous on a token minted before the claim", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore.getState().setSdkSession(sdkSession(WALLET_A));

            expect(client.identify).not.toHaveBeenCalled();
            expect(client.register).toHaveBeenCalledWith({ wallet: WALLET_A });
        });

        it("identifies once a renewed token carries the group", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore.getState().setSdkSession(sdkSession(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));

            expect(client.identify).toHaveBeenCalledTimes(1);
            expect(client.identify).toHaveBeenCalledWith(
                "group-a",
                expect.objectContaining({ wallet: WALLET_A })
            );
        });

        it("ignores the group of another wallet's token", async () => {
            const { client, sessionStore } = await start();
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_B, "group-b"));
            sessionStore.getState().setSession(session(WALLET_A));

            expect(client.identify).not.toHaveBeenCalled();
        });

        it("follows a wallet moved to another group", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-m"));

            expect(client.identify).toHaveBeenLastCalledWith(
                "group-m",
                expect.anything()
            );
        });

        it("identifies a rehydrated session at start", async () => {
            const loaded = await load();
            loaded.sessionStore.setState({
                session: session(WALLET_A),
                sdkSession: sdkSession(WALLET_A, "group-a"),
            });
            loaded.startAnalyticsClient("wallet");
            loaded.startIdentity();
            expect(created[0].identify).toHaveBeenCalledWith(
                "group-a",
                expect.anything()
            );
        });

        it("drops the previous person when another wallet logs in before its group is known", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));
            sessionStore.getState().setSession(session(WALLET_B));

            expect(client.reset).toHaveBeenCalledTimes(1);
            expect(client.isIdentified).toBe(false);
            expect(client.register).toHaveBeenLastCalledWith({
                wallet: WALLET_B,
            });
            expect(crashlyticsMock.setUserId).toHaveBeenLastCalledWith(
                WALLET_B
            );

            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_B, "group-b"));
            expect(client.identify).toHaveBeenLastCalledWith(
                "group-b",
                expect.objectContaining({ wallet: WALLET_B })
            );
        });
    });

    describe("logout", () => {
        it("resets the client, clears the wallet and the Crashlytics user", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));
            sessionStore.getState().clearSession();

            expect(client.reset).toHaveBeenCalledTimes(1);
            expect(client.register).toHaveBeenLastCalledWith({
                wallet: undefined,
            });
            expect(crashlyticsMock.setUserId).toHaveBeenLastCalledWith("");
        });

        it("re-identifies the same wallet after logging back in", async () => {
            const { client, sessionStore } = await start();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));
            sessionStore.getState().clearSession();
            sessionStore.getState().setSession(session(WALLET_A));
            sessionStore
                .getState()
                .setSdkSession(sdkSession(WALLET_A, "group-a"));
            expect(client.identify).toHaveBeenCalledTimes(2);
        });

        it("drops a persisted identity when no session is left at start", async () => {
            const loaded = await load();
            loaded.startAnalyticsClient("wallet");
            created[0].identify("group-a");
            loaded.startIdentity();
            expect(created[0].reset).toHaveBeenCalledTimes(1);
        });

        it("does not reset an anonymous visitor", async () => {
            const { client } = await start();
            expect(client.reset).not.toHaveBeenCalled();
        });
    });

    describe("host anonymous id", () => {
        it("re-keys the hosted surface's anonymous id", async () => {
            const { client, setHostAnonymousId } = await start("listener");
            setHostAnonymousId("sdk-client");
            expect(client.distinctId).toBe("sdk-client");
        });

        it("ignores an empty host id", async () => {
            const { client, setHostAnonymousId } = await start("listener");
            setHostAnonymousId("sdk-client");
            setHostAnonymousId("");
            setHostAnonymousId(undefined);
            expect(client.distinctId).toBe("sdk-client");
        });
    });
});
