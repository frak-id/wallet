import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const LOADER_URL =
    "https://cdn.jsdelivr.net/npm/@frak-labs/components@9.9.9/cdn/loader.js";

const loaderImported = vi.fn();

const bootObservations = () =>
    (
        window as unknown as {
            __frakIframeBoot?: {
                observations: WeakMap<HTMLIFrameElement, unknown>;
            };
        }
    ).__frakIframeBoot?.observations;

async function runShim() {
    vi.resetModules();
    vi.doMock(LOADER_URL, () => {
        loaderImported();
        return {};
    });
    await import("./components");
    await vi.waitFor(() => expect(loaderImported).toHaveBeenCalled());
}

const metadata = { name: "Test" };

const listenerIframe = () =>
    document.querySelector<HTMLIFrameElement>("#frak-wallet");

describe("components.js shim", () => {
    beforeEach(() => {
        vi.stubEnv("SDK_VERSION", "9.9.9");
        loaderImported.mockClear();
        Reflect.set(window, "__frakEnv", {
            wallet: "https://wallet.frak.id",
            backend: "https://backend.frak.id",
        });
        window.FrakSetup = { config: { metadata } };
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
        document.body.innerHTML = "";
    });

    it("starts the listener iframe, then imports the loader", async () => {
        await runShim();

        const iframe = listenerIframe();
        expect(iframe?.src).toBe("https://wallet.frak.id/listener");
        expect(iframe?.hasAttribute("data-frak-shim")).toBe(true);
        expect(iframe?.parentElement).toBe(document.body);
        expect(loaderImported).toHaveBeenCalledTimes(1);
    });

    it("uses the configured environment", async () => {
        window.FrakSetup = { config: { env: "dev", metadata } };

        await runShim();

        expect(listenerIframe()?.src).toBe(
            "https://wallet-dev.frak.id/listener"
        );
    });

    it("takes the preload hint from the config", async () => {
        window.FrakSetup = {
            config: { preload: ["sharing", "modal"], metadata },
        };

        await runShim();

        expect(listenerIframe()?.src).toBe(
            "https://wallet.frak.id/listener#preload=sharing,modal"
        );
    });

    it("detects the preload hint from the page when the config has none", async () => {
        document.body.append(document.createElement("frak-button-share"));

        await runShim();

        expect(listenerIframe()?.src).toBe(
            "https://wallet.frak.id/listener#preload=sharing"
        );
    });

    it("watches the listener boot before it sets src", async () => {
        let observedAtSrc: unknown;
        const srcSetter = vi
            .spyOn(HTMLIFrameElement.prototype, "src", "set")
            .mockImplementation(function (this: HTMLIFrameElement) {
                observedAtSrc = bootObservations()?.get(this);
            });

        await runShim();

        expect(srcSetter).toHaveBeenCalled();
        expect(observedAtSrc).toMatchObject({ listenerSeen: false });
    });

    it("skips without FrakSetup.config but still imports the loader", async () => {
        window.FrakSetup = {};

        await runShim();

        expect(listenerIframe()).toBeNull();
        expect(loaderImported).toHaveBeenCalledTimes(1);
    });

    it("skips while the document is loading but still imports the loader", async () => {
        vi.spyOn(document, "readyState", "get").mockReturnValue("loading");

        await runShim();

        expect(listenerIframe()).toBeNull();
        expect(loaderImported).toHaveBeenCalledTimes(1);
    });

    it("still imports the loader when starting the iframe throws", async () => {
        window.FrakSetup = {
            config: {
                env: { wallet: "not a url", backend: "not a url" },
                metadata,
            },
        };
        vi.resetModules();
        vi.doMock(LOADER_URL, () => {
            loaderImported();
            return {};
        });

        await expect(import("./components")).rejects.toThrow();

        await vi.waitFor(() => expect(loaderImported).toHaveBeenCalledTimes(1));
        expect(listenerIframe()).toBeNull();
    });

    it("skips when an iframe already exists but still imports the loader", async () => {
        const existing = document.createElement("iframe");
        existing.id = "frak-wallet";
        document.body.append(existing);

        await runShim();

        expect(document.querySelectorAll("#frak-wallet")).toHaveLength(1);
        expect(listenerIframe()).toBe(existing);
        expect(existing.hasAttribute("data-frak-shim")).toBe(false);
        expect(loaderImported).toHaveBeenCalledTimes(1);
    });
});
