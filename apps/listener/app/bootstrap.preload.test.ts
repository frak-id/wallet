import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loaded = vi.hoisted(() => ({ sharing: vi.fn(), i18n: vi.fn() }));

vi.mock("@/ui/runtime", () => ({}));
vi.mock("@/i18nPreload", () => ({ warmI18nLocale: loaded.i18n }));

const context = {
    merchantId: "merchant-1",
    origin: "https://merchant.example",
    sourceUrl: "https://merchant.example/product",
};

async function boot(hash: string) {
    window.history.replaceState({}, "", `/listener${hash}`);
    const { bootstrap } = await import("./bootstrap");
    const { resolvingContextStore } = await import(
        "@/module/stores/resolvingContextStore"
    );
    return { ...bootstrap(), store: resolvingContextStore };
}

const nextTasks = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("bootstrap preload hints", () => {
    const originalUrl = window.location.href;

    beforeEach(() => {
        vi.resetModules();
        vi.doMock("@/module/sharing/component/SharingPage", () => {
            loaded.sharing();
            return {};
        });
        loaded.sharing.mockClear();
        loaded.i18n.mockClear();
    });

    afterEach(() => {
        window.history.replaceState({}, "", originalUrl);
    });

    it("warms translations at boot but no chunk before resolved-config", async () => {
        const { cleanup } = await boot("#preload=sharing");
        await nextTasks();

        expect(loaded.i18n).toHaveBeenCalledTimes(1);
        expect(loaded.sharing).not.toHaveBeenCalled();
        cleanup();
    });

    it("warms the sharing chunk once resolved-config sets the context", async () => {
        const { cleanup, store } = await boot("#preload=sharing");

        store.getState().setContext(context);

        await vi.waitFor(() => expect(loaded.sharing).toHaveBeenCalledTimes(1));
        cleanup();
    });

    it("warms nothing without a preload hint", async () => {
        const { cleanup, store } = await boot("");

        store.getState().setContext(context);
        await nextTasks();

        expect(loaded.i18n).not.toHaveBeenCalled();
        expect(loaded.sharing).not.toHaveBeenCalled();
        cleanup();
    });
});
