import { vi } from "vitest";

vi.mock("../../config/clientId", () => ({
    getClientId: vi.fn(() => "mock-client-id-for-test"),
    initClientId: vi.fn(() => Promise.resolve("mock-client-id-for-test")),
}));

vi.mock("../analytics/sdkAnalytics", () => ({
    getSdkAnalytics: vi.fn(() => undefined),
}));

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
} from "../../../tests/vitest-fixtures";
import { initClientId } from "../../config/clientId";
import { setEnvironment } from "../../config/environment";
import type { FrakWalletSdkConfig } from "../../types";
import type { PostHogClient } from "../analytics/postHogClient";
import { getSdkAnalytics } from "../analytics/sdkAnalytics";
import {
    getIframeBootObservation,
    observeIframeBoot,
    SHIM_IFRAME_ATTRIBUTE,
} from "./iframeBoot";
import {
    changeIframeVisibility,
    createIframe,
    findIframeInOpener,
    IFRAME_REPLACED_EVENT,
} from "./iframeHelper";

describe("iframeHelper", () => {
    describe("createIframe", () => {
        let mockIframe: HTMLIFrameElement;
        let appendChildSpy: ReturnType<typeof vi.fn>;
        let querySelectorSpy: ReturnType<typeof vi.fn>;
        let createElementSpy: ReturnType<typeof vi.fn>;

        beforeEach(() => {
            // The env is a page-level singleton that a config without `env`
            // deliberately leaves alone, so each case has to state its own.
            setEnvironment("prod");

            // Create mock iframe
            mockIframe = {
                id: "",
                name: "",
                allow: "",
                src: "",
                style: {} as CSSStyleDeclaration,
                addEventListener: vi.fn((event, handler) => {
                    if (event === "load") {
                        // Simulate immediate load
                        setTimeout(() => handler(), 0);
                    }
                }),
                remove: vi.fn(),
            } as unknown as HTMLIFrameElement;

            // Mock document methods
            createElementSpy = vi
                .spyOn(document, "createElement")
                .mockReturnValue(mockIframe);
            querySelectorSpy = vi
                .spyOn(document, "querySelector")
                .mockReturnValue(null);
            appendChildSpy = vi
                .spyOn(document.body, "appendChild")
                .mockReturnValue(mockIframe);
        });

        afterEach(() => {
            createElementSpy.mockRestore();
            querySelectorSpy.mockRestore();
            appendChildSpy.mockRestore();
        });

        it("should create iframe with correct properties", async () => {
            await createIframe({});

            expect(document.createElement).toHaveBeenCalledWith("iframe");
            expect(mockIframe.id).toBe("frak-wallet");
            expect(mockIframe.name).toBe("frak-wallet");
            expect(mockIframe.allow).toContain("publickey-credentials-get");
        });

        it("should append iframe to document body", async () => {
            await createIframe({});

            expect(document.body.appendChild).toHaveBeenCalledWith(mockIframe);
        });

        it("should set iframe src to default wallet URL", async () => {
            await createIframe({});

            expect(mockIframe.src).toBe(
                "https://wallet.frak.id/listener?clientId=mock-client-id-for-test"
            );
        });

        it("should hand the SDK analytics session to the listener", async () => {
            vi.mocked(getSdkAnalytics).mockReturnValueOnce({
                sessionId: "sdk-session-id",
            } as PostHogClient);

            await createIframe({});

            expect(mockIframe.src).toBe(
                "https://wallet.frak.id/listener?clientId=mock-client-id-for-test&sessionId=sdk-session-id"
            );
        });

        describe("preconnect hints", () => {
            const hint = (origin: string) =>
                document.head.querySelector(
                    `link[rel="preconnect"][href="${origin}"]`
                );

            beforeEach(() => {
                for (const link of document.head.querySelectorAll(
                    "link[data-frak-preconnect]"
                )) {
                    link.remove();
                }
                createElementSpy.mockImplementation((tag: string) =>
                    tag === "iframe"
                        ? mockIframe
                        : Document.prototype.createElement.call(document, tag)
                );
            });

            it("should hint the wallet without crossorigin and the backend with it", async () => {
                await createIframe({});

                expect(
                    hint("https://wallet.frak.id")?.hasAttribute("crossorigin")
                ).toBe(false);
                expect(
                    hint("https://backend.frak.id")?.hasAttribute("crossorigin")
                ).toBe(true);
            });

            it("should hint before the client id is derived", async () => {
                let hintedWhenDeriving = false;
                vi.mocked(initClientId).mockImplementationOnce(async () => {
                    hintedWhenDeriving =
                        !!hint("https://wallet.frak.id") &&
                        !!hint("https://backend.frak.id");
                    return "mock-client-id-for-test";
                });

                await createIframe({});

                expect(hintedWhenDeriving).toBe(true);
            });
        });

        it("should use the named dev environment's wallet URL", async () => {
            const config: FrakWalletSdkConfig = {
                env: "dev",
                metadata: { name: "Test" },
            };

            await createIframe({ config });

            expect(mockIframe.src).toBe(
                "https://wallet-dev.frak.id/listener?clientId=mock-client-id-for-test"
            );
        });

        it("should use a custom environment's wallet URL", async () => {
            const config: FrakWalletSdkConfig = {
                env: {
                    wallet: "https://custom-wallet.com",
                    backend: "https://custom-backend.com",
                },
                metadata: { name: "Test" },
            };

            await createIframe({ config });

            expect(mockIframe.src).toBe(
                "https://custom-wallet.com/listener?clientId=mock-client-id-for-test"
            );
        });

        it("should watch the listener boot before loading it", async () => {
            await createIframe({});

            expect(getIframeBootObservation(mockIframe)).toMatchObject({
                listenerSeen: false,
                loadedAt: expect.any(Number),
            });
        });

        it("should remove existing iframe before creating new one", async () => {
            const existingIframe = {
                hasAttribute: vi.fn(() => false),
                dispatchEvent: vi.fn(),
                remove: vi.fn(),
            } as unknown as HTMLIFrameElement;

            querySelectorSpy.mockReturnValue(existingIframe);

            await createIframe({});

            expect(document.querySelector).toHaveBeenCalledWith("#frak-wallet");
            expect(existingIframe.remove).toHaveBeenCalled();
        });

        it("should resolve promise on iframe load", async () => {
            const result = await createIframe({});

            expect(result).toBe(mockIframe);
        });

        it("should set iframe as initially hidden", async () => {
            await createIframe({});

            // Check that hidden styles were applied
            expect(mockIframe.style.width).toBe("0");
            expect(mockIframe.style.height).toBe("0");
        });

        it("should set zIndex from baseIframeProps", async () => {
            await createIframe({});

            expect(mockIframe.style.zIndex).toBe("2000001");
        });

        it("should append #preload=... when config.preload is non-empty", async () => {
            const config: FrakWalletSdkConfig = {
                metadata: { name: "Test" },
                preload: ["sharing"],
            };

            await createIframe({ config });

            expect(mockIframe.src).toBe(
                "https://wallet.frak.id/listener?clientId=mock-client-id-for-test#preload=sharing"
            );
        });

        it("should join multiple preload options with comma", async () => {
            const config: FrakWalletSdkConfig = {
                metadata: { name: "Test" },
                preload: ["sharing", "modal"],
            };

            await createIframe({ config });

            expect(mockIframe.src).toBe(
                "https://wallet.frak.id/listener?clientId=mock-client-id-for-test#preload=sharing,modal"
            );
        });

        it("should omit the preload hash when config.preload is an empty array", async () => {
            const config: FrakWalletSdkConfig = {
                metadata: { name: "Test" },
                preload: [],
            };

            await createIframe({ config });

            expect(mockIframe.src).toBe(
                "https://wallet.frak.id/listener?clientId=mock-client-id-for-test"
            );
        });
    });

    describe("createIframe with a shim iframe", () => {
        const replaced = vi.fn();

        function shimIframe(src: string, observed = true) {
            const iframe = document.createElement("iframe");
            iframe.id = "frak-wallet";
            iframe.setAttribute(SHIM_IFRAME_ATTRIBUTE, "");
            if (observed) observeIframeBoot(iframe, src);
            iframe.src = src;
            iframe.addEventListener(IFRAME_REPLACED_EVENT, replaced);
            document.body.appendChild(iframe);
            return iframe;
        }

        async function loadFreshIframe(
            creation: Promise<HTMLIFrameElement | undefined>,
            previous: HTMLIFrameElement
        ) {
            const fresh = await vi.waitFor(() => {
                const current = document.querySelector("#frak-wallet");
                if (!current || current === previous)
                    throw new Error("pending");
                return current;
            });
            fresh.dispatchEvent(new Event("load"));
            return creation;
        }

        beforeEach(() => {
            setEnvironment("prod");
            replaced.mockClear();
        });

        afterEach(() => {
            document.querySelector("#frak-wallet")?.remove();
        });

        it("adopts a matching shim iframe once its load fires", async () => {
            const shim = shimIframe("https://wallet.frak.id/listener");
            const creation = createIframe({});
            shim.dispatchEvent(new Event("load"));

            expect(await creation).toBe(shim);
            expect(shim.isConnected).toBe(true);
            expect(shim.hasAttribute(SHIM_IFRAME_ATTRIBUTE)).toBe(false);
            expect(replaced).not.toHaveBeenCalled();
            expect(shim.src).toBe("https://wallet.frak.id/listener");
        });

        it("derives the client id while the adopted iframe loads", async () => {
            vi.mocked(initClientId).mockClear();
            const shim = shimIframe("https://wallet.frak.id/listener");

            const creation = createIframe({});
            expect(initClientId).toHaveBeenCalledTimes(1);

            shim.dispatchEvent(new Event("load"));
            expect(await creation).toBe(shim);
        });

        it("stops watching a shim iframe it replaces", async () => {
            const shim = shimIframe("https://wallet-dev.frak.id/listener");
            const removeListener = vi.spyOn(window, "removeEventListener");

            await loadFreshIframe(createIframe({}), shim);

            expect(removeListener).toHaveBeenCalledWith(
                "message",
                expect.any(Function)
            );
            removeListener.mockRestore();
        });

        it("resolves at once when the shim iframe already loaded", async () => {
            const shim = shimIframe("https://wallet.frak.id/listener");
            shim.dispatchEvent(new Event("load"));

            expect(await createIframe({})).toBe(shim);
        });

        it("builds a fresh iframe on a second call after adopting", async () => {
            const shim = shimIframe("https://wallet.frak.id/listener");
            shim.dispatchEvent(new Event("load"));
            await createIframe({});

            const fresh = await loadFreshIframe(createIframe({}), shim);

            expect(fresh).not.toBe(shim);
            expect(shim.isConnected).toBe(false);
            expect(replaced).toHaveBeenCalledTimes(1);
        });

        it("replaces a shim iframe built for another origin", async () => {
            const shim = shimIframe("https://wallet-dev.frak.id/listener");

            const fresh = await loadFreshIframe(createIframe({}), shim);

            expect(fresh?.src).toContain("https://wallet.frak.id/listener");
            expect(shim.isConnected).toBe(false);
            expect(replaced).toHaveBeenCalledTimes(1);
        });

        it("replaces a marked iframe nobody observed", async () => {
            const shim = shimIframe("https://wallet.frak.id/listener", false);

            const fresh = await loadFreshIframe(createIframe({}), shim);

            expect(fresh).not.toBe(shim);
            expect(shim.isConnected).toBe(false);
        });

        it("replaces an unmarked iframe even when it was observed", async () => {
            const shim = shimIframe("https://wallet.frak.id/listener");
            shim.removeAttribute(SHIM_IFRAME_ATTRIBUTE);

            const fresh = await loadFreshIframe(createIframe({}), shim);

            expect(fresh).not.toBe(shim);
            expect(shim.isConnected).toBe(false);
        });
    });

    describe("changeIframeVisibility", () => {
        // No `showPopover`, mirroring a browser below the Popover API floor.
        let mockIframe: HTMLIFrameElement;

        const topLayerIframe = () => {
            const attributes = new Set<string>();
            return {
                style: {} as CSSStyleDeclaration,
                setAttribute: vi.fn((name: string) => attributes.add(name)),
                removeAttribute: vi.fn((name: string) =>
                    attributes.delete(name)
                ),
                hasAttribute: vi.fn((name: string) => attributes.has(name)),
                showPopover: vi.fn(),
                hidePopover: vi.fn(),
            } as unknown as HTMLIFrameElement;
        };

        beforeEach(() => {
            mockIframe = {
                style: {} as CSSStyleDeclaration,
            } as HTMLIFrameElement;
        });

        describe("when hiding iframe (isVisible: false)", () => {
            it("should set width and height to 0", () => {
                changeIframeVisibility({
                    iframe: mockIframe,
                    isVisible: false,
                });

                expect(mockIframe.style.width).toBe("0");
                expect(mockIframe.style.height).toBe("0");
            });

            it("should set border to 0", () => {
                changeIframeVisibility({
                    iframe: mockIframe,
                    isVisible: false,
                });

                expect(mockIframe.style.border).toBe("0");
            });

            it("should set position to fixed", () => {
                changeIframeVisibility({
                    iframe: mockIframe,
                    isVisible: false,
                });

                expect(mockIframe.style.position).toBe("fixed");
            });

            it("should move iframe off-screen", () => {
                changeIframeVisibility({
                    iframe: mockIframe,
                    isVisible: false,
                });

                expect(mockIframe.style.top).toBe("-1000px");
                expect(mockIframe.style.left).toBe("-1000px");
            });

            it("should leave the top layer and drop the popover attribute", () => {
                const iframe = topLayerIframe();

                changeIframeVisibility({ iframe, isVisible: true });
                changeIframeVisibility({ iframe, isVisible: false });

                expect(iframe.hidePopover).toHaveBeenCalled();
                expect(iframe.removeAttribute).toHaveBeenCalledWith("popover");
            });

            it("should drop the popover attribute even when it was never shown", () => {
                const iframe = topLayerIframe();
                vi.mocked(iframe.hidePopover).mockImplementation(() => {
                    throw new Error("not showing");
                });

                expect(() =>
                    changeIframeVisibility({ iframe, isVisible: false })
                ).not.toThrow();
                expect(iframe.removeAttribute).toHaveBeenCalledWith("popover");
            });
        });

        describe("when showing iframe (isVisible: true)", () => {
            it("should promote the iframe into the top layer", () => {
                const iframe = topLayerIframe();

                changeIframeVisibility({ iframe, isVisible: true });

                expect(iframe.setAttribute).toHaveBeenCalledWith(
                    "popover",
                    "manual"
                );
                expect(iframe.showPopover).toHaveBeenCalled();
            });

            it("should stay promoted when a second show event arrives", () => {
                const iframe = topLayerIframe();

                changeIframeVisibility({ iframe, isVisible: true });
                changeIframeVisibility({ iframe, isVisible: true });

                expect(iframe.showPopover).toHaveBeenCalledTimes(1);
                expect(iframe.removeAttribute).not.toHaveBeenCalled();
                expect(iframe.hasAttribute("popover")).toBe(true);
            });

            it("should drop the popover attribute when promotion fails", () => {
                const iframe = topLayerIframe();
                vi.mocked(iframe.showPopover).mockImplementation(() => {
                    throw new Error("unsupported");
                });

                expect(() =>
                    changeIframeVisibility({ iframe, isVisible: true })
                ).not.toThrow();
                expect(iframe.removeAttribute).toHaveBeenCalledWith("popover");
            });

            it("should stay on z-index alone where the top layer is unsupported", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.position).toBe("fixed");
            });

            it("should neutralise the box the UA popover styles add", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.margin).toBe("0");
                expect(mockIframe.style.padding).toBe("0");
                expect(mockIframe.style.border).toBe("0");
            });

            it("should stay transparent so the host page shows through", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.backgroundColor).toBe("transparent");
            });

            it("should set full screen dimensions", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.width).toBe("100%");
                expect(mockIframe.style.height).toBe("100%");
            });

            it("should position at top-left", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.top).toBe("0");
                expect(mockIframe.style.left).toBe("0");
            });

            it("should set position to fixed", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.position).toBe("fixed");
            });

            it("should enable pointer events", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });

                expect(mockIframe.style.pointerEvents).toBe("auto");
            });
        });

        describe("toggling visibility", () => {
            it("should hide then show correctly", () => {
                changeIframeVisibility({ iframe: mockIframe, isVisible: true });
                expect(mockIframe.style.width).toBe("100%");

                changeIframeVisibility({
                    iframe: mockIframe,
                    isVisible: false,
                });
                expect(mockIframe.style.width).toBe("0");
            });

            it("should show then hide correctly", () => {
                changeIframeVisibility({
                    iframe: mockIframe,
                    isVisible: false,
                });
                expect(mockIframe.style.top).toBe("-1000px");

                changeIframeVisibility({ iframe: mockIframe, isVisible: true });
                expect(mockIframe.style.top).toBe("0");
            });
        });
    });

    describe("findIframeInOpener", () => {
        let originalOpener: Window;
        let consoleErrorSpy: any;

        beforeEach(() => {
            originalOpener = window.opener;
            consoleErrorSpy = vi
                .spyOn(console, "error")
                .mockImplementation(() => {});
        });

        afterEach(() => {
            window.opener = originalOpener;
            consoleErrorSpy.mockRestore();
        });

        it("should return null when window.opener is not available", () => {
            window.opener = null;

            const result = findIframeInOpener();

            expect(result).toBeNull();
        });

        it("should find iframe in window.opener with default pathname", () => {
            const mockOpener = {
                location: {
                    origin: window.location.origin,
                    pathname: "/listener",
                },
                frames: [],
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener();

            expect(result).toBe(mockOpener);
        });

        it("should find iframe with custom pathname", () => {
            const mockOpener = {
                location: {
                    origin: window.location.origin,
                    pathname: "/custom-iframe",
                },
                frames: [],
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener("/custom-iframe");

            expect(result).toBe(mockOpener);
        });

        it("should search through frames in window.opener", () => {
            const matchingFrame = {
                location: {
                    origin: window.location.origin,
                    pathname: "/listener",
                },
            } as unknown as Window;

            const nonMatchingFrame = {
                location: {
                    origin: window.location.origin,
                    pathname: "/other",
                },
            } as unknown as Window;

            const mockOpener = {
                location: {
                    origin: window.location.origin,
                    pathname: "/parent",
                },
                frames: [nonMatchingFrame, matchingFrame],
                length: 2,
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener();

            expect(result).toBe(matchingFrame);
        });

        it("should return null when no matching frame is found", () => {
            const mockOpener = {
                location: {
                    origin: window.location.origin,
                    pathname: "/wrong",
                },
                frames: [],
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener("/listener");

            expect(result).toBeNull();
        });

        it("should handle cross-origin frames gracefully", () => {
            const crossOriginFrame = {
                get location() {
                    throw new Error(
                        "SecurityError: Blocked a frame with origin"
                    );
                },
            } as unknown as Window;

            const mockOpener = {
                location: {
                    origin: window.location.origin,
                    pathname: "/parent",
                },
                frames: [crossOriginFrame],
                length: 1,
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener();

            expect(result).toBeNull();
        });

        it("should handle errors during frame search", () => {
            const mockOpener = {
                location: {
                    origin: window.location.origin,
                    pathname: "/parent",
                },
                get frames() {
                    throw new Error("Access denied");
                },
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener();

            expect(result).toBeNull();
            expect(consoleErrorSpy).toHaveBeenCalled();
        });

        it("should match origin correctly", () => {
            const wrongOriginFrame = {
                location: {
                    origin: "https://different-origin.com",
                    pathname: "/listener",
                },
            } as unknown as Window;

            const mockOpener = {
                location: {
                    origin: "https://different-origin.com",
                    pathname: "/parent",
                },
                frames: [wrongOriginFrame],
                length: 1,
            } as unknown as Window;

            window.opener = mockOpener;

            const result = findIframeInOpener();

            expect(result).toBeNull();
        });
    });
});
