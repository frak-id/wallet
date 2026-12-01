import type { Address, Hex } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WebAuthNWallet } from "../../types/WebAuthN";

const fakePostHog = await vi.hoisted(
    () => import("../../test/fakePostHogClient")
);
vi.mock("@frak-labs/core-sdk", fakePostHog.mockCoreSdk);
const created = fakePostHog.createdClients;

vi.mock("../lib/inApp", () => ({
    isInIframe: false,
}));

const platformMocks = vi.hoisted(() => ({
    isTauri: vi.fn(() => false),
    isIOS: vi.fn(() => false),
    isAndroid: vi.fn(() => false),
    isStandalonePwa: vi.fn(() => false),
}));
vi.mock("@frak-labs/app-essentials/utils/platform", () => ({
    get IS_TAURI() {
        return platformMocks.isTauri();
    },
    get IS_IOS() {
        return platformMocks.isIOS();
    },
    get IS_ANDROID() {
        return platformMocks.isAndroid();
    },
    isStandalonePwa: () => platformMocks.isStandalonePwa(),
}));

async function load() {
    vi.resetModules();
    return import("./index");
}

const baseSession: WebAuthNWallet = {
    type: "webauthn",
    address: "0x1234567890123456789012345678901234567890" as Address,
    publicKey: { x: "0xabc" as Hex, y: "0xdef" as Hex },
    authenticatorId: "auth-id",
};

describe("Analytics", () => {
    fakePostHog.usePostHogStage();

    beforeEach(() => {
        window.localStorage.clear();
        vi.clearAllMocks();
    });

    describe("getPlatformInfo", () => {
        it("returns web platform when not in Tauri", async () => {
            const { getPlatformInfo } = await load();
            expect(getPlatformInfo()).toEqual({
                isTauri: false,
                platform: "web",
            });
        });

        it("returns ios when in Tauri iOS", async () => {
            platformMocks.isTauri.mockReturnValue(true);
            platformMocks.isIOS.mockReturnValue(true);
            const { getPlatformInfo } = await load();
            expect(getPlatformInfo()).toEqual({
                isTauri: true,
                platform: "ios",
            });
            platformMocks.isTauri.mockReturnValue(false);
            platformMocks.isIOS.mockReturnValue(false);
        });

        it("returns android when in Tauri Android", async () => {
            platformMocks.isTauri.mockReturnValue(true);
            platformMocks.isAndroid.mockReturnValue(true);
            const { getPlatformInfo } = await load();
            expect(getPlatformInfo()).toEqual({
                isTauri: true,
                platform: "android",
            });
            platformMocks.isTauri.mockReturnValue(false);
            platformMocks.isAndroid.mockReturnValue(false);
        });

        it("returns unknown for desktop Tauri", async () => {
            platformMocks.isTauri.mockReturnValue(true);
            const { getPlatformInfo } = await load();
            expect(getPlatformInfo()).toEqual({
                isTauri: true,
                platform: "unknown",
            });
            platformMocks.isTauri.mockReturnValue(false);
        });
    });

    describe("initAnalytics", () => {
        it("registers the baseline super properties", async () => {
            const { initAnalytics } = await load();
            initAnalytics("wallet");
            expect(created).toHaveLength(1);
            expect(created[0].register).toHaveBeenCalledWith({
                surface: "wallet",
                isIframe: false,
                isPwa: false,
                iframeReferrer: undefined,
                app_version: process.env.APP_VERSION,
                isTauri: false,
                platform: "web",
            });
        });

        it("keys a hosted surface on the host id and borrows the SDK session", async () => {
            const { initAnalytics } = await load();
            initAnalytics("listener", {
                hostAnonymousId: "sdk-anon",
                hostSessionId: "sdk-session",
            });
            expect(created[0].distinctId).toBe("sdk-anon");
            expect(created[0].sessionId).toBe("sdk-session");
        });

        it("adopts a session handed over after boot", async () => {
            const { initAnalytics, setHostSessionId } = await load();
            initAnalytics("listener", { hostAnonymousId: "sdk-anon" });
            setHostSessionId("late-session");
            expect(created[0].sessionId).toBe("late-session");
        });

        it("replays what was tracked before init", async () => {
            const { initAnalytics, trackEvent, updateGlobalProperties } =
                await load();
            updateGlobalProperties({ merchant_id: "m-1" });
            trackEvent("user_logged_in");
            initAnalytics("wallet");
            expect(created[0].register).toHaveBeenCalledWith({
                merchant_id: "m-1",
            });
            expect(created[0].capture).toHaveBeenCalledWith(
                "user_logged_in",
                undefined
            );
        });

        it("reports unhandled rejections as $exception", async () => {
            vi.spyOn(console, "error").mockImplementation(() => {});
            const { initAnalytics } = await load();
            initAnalytics("wallet");
            const rejection = new Event("unhandledrejection");
            Object.assign(rejection, { reason: new Error("lost promise") });
            window.dispatchEvent(rejection);

            await vi.waitFor(() =>
                expect(created[0].capture).toHaveBeenCalledWith(
                    "$exception",
                    expect.objectContaining({
                        source: "unhandled_rejection",
                        $exception_level: "error",
                    })
                )
            );
            const properties = created[0].capture.mock.calls.find(
                ([name]) => name === "$exception"
            )?.[1];
            expect(properties.$exception_list[0]).toMatchObject({
                value: "lost promise",
                mechanism: { handled: false },
            });
        });
    });

    describe("updateGlobalProperties", () => {
        it("registers super properties on the client", async () => {
            const { initAnalytics, updateGlobalProperties } = await load();
            initAnalytics("wallet");
            updateGlobalProperties({ wallet: "0x1234" as Address });
            expect(created[0].register).toHaveBeenLastCalledWith({
                wallet: "0x1234",
            });
        });
    });

    describe("capturePageview", () => {
        it("sends $pageview through the client", async () => {
            const { initAnalytics, capturePageview } = await load();
            initAnalytics("wallet_standalone");
            capturePageview();
            expect(created[0].capturePageview).toHaveBeenCalledTimes(1);
        });
    });

    describe("setInstallSource", () => {
        it("sets the install source on the person", async () => {
            const { initAnalytics, setInstallSource } = await load();
            setInstallSource("install_referrer");
            initAnalytics("wallet");
            expect(created[0].setPersonProperties).toHaveBeenCalledWith({
                install_source: "install_referrer",
            });
        });
    });

    describe("identifyAuthenticatedUser", () => {
        it("sets the wallet property and emits user_logged_in", async () => {
            const { initAnalytics, identifyAuthenticatedUser } = await load();
            initAnalytics("wallet");
            identifyAuthenticatedUser(baseSession);
            expect(created[0].register).toHaveBeenCalledWith({
                wallet: baseSession.address,
            });
            expect(created[0].capture).toHaveBeenCalledWith(
                "user_logged_in",
                undefined
            );
            // The person is the SDK JWT's identity group, never the wallet.
            expect(created[0].distinctId).not.toBe(baseSession.address);
        });

        it("does NOT emit the domain _completed event", async () => {
            const { initAnalytics, identifyAuthenticatedUser } = await load();
            initAnalytics("wallet");
            identifyAuthenticatedUser(baseSession);
            const tracked = created[0].capture.mock.calls.map((c) => c[0]);
            expect(tracked).toContain("user_logged_in");
            expect(tracked).not.toContain("login_completed");
            expect(tracked).not.toContain("register_completed");
        });
    });

    describe("extractAuthError", () => {
        it("pulls reason + error_type from a real Error", async () => {
            const { extractAuthError } = await load();
            expect(extractAuthError(new TypeError("boom"))).toEqual({
                reason: "boom",
                error_type: "TypeError",
            });
        });

        it("falls back to the name when the message is empty", async () => {
            const { extractAuthError } = await load();
            const err = new Error("");
            err.name = "CustomError";
            expect(extractAuthError(err)).toEqual({
                reason: "CustomError",
                error_type: "CustomError",
            });
        });

        it("accepts a string directly", async () => {
            const { extractAuthError } = await load();
            expect(extractAuthError("plain string")).toEqual({
                reason: "plain string",
                error_type: undefined,
            });
        });

        it("returns unknown for other shapes", async () => {
            const { extractAuthError } = await load();
            expect(extractAuthError({ nope: true })).toEqual({
                reason: "unknown",
                error_type: undefined,
            });
        });
    });
});
