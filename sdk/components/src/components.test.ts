import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import shimSource from "./components.ts?raw";

const LOADER_URL =
    "https://cdn.jsdelivr.net/npm/@frak-labs/components@9.9.9/cdn/loader.js";
const CDN = "https://cdn.jsdelivr.net/npm/@frak-labs/components@9.9.9/cdn/";

const TABLE = {
    "frak-button-share": ["ButtonShare.a.js", "jsx.b.js"],
    "frak-other": ["jsx.b.js", "Other.c.js"],
};

// A dynamic import cannot be observed synchronously under vitest, and order is the behaviour here,
// so the shim runs as a function with `import(` swapped for a recorder (as tsdown.shim-output.ts does).
const shim = new Function(
    "startEarlyRequests",
    "__load",
    "__FRAK_SHIM_PRELOADS__",
    "process",
    ts
        .transpileModule(shimSource, {
            compilerOptions: { target: ts.ScriptTarget.ES2022 },
        })
        .outputText.replace(/^import .*$/m, "")
        .replaceAll("import(", "__load(")
);

const events: string[] = [];
const startEarlyRequests = vi.fn<(config: unknown) => boolean>();

function runShim(): void {
    shim(
        startEarlyRequests,
        (url: string) => events.push(`loader:${url}`),
        TABLE,
        { env: { SDK_VERSION: "9.9.9" } }
    );
}

const links = () =>
    [...document.head.querySelectorAll<HTMLLinkElement>("link")].map(
        (link) => ({
            rel: link.rel,
            href: link.getAttribute("href"),
            ep: Reflect.get(link, "ep"),
        })
    );

const config = { metadata: { name: "Test" } };

describe("components.js shim", () => {
    beforeEach(() => {
        events.length = 0;
        startEarlyRequests.mockReset().mockImplementation(() => {
            events.push("early");
            return true;
        });
        const append = document.head.append.bind(document.head);
        vi.spyOn(document.head, "append").mockImplementation((...nodes) => {
            events.push("link");
            append(...nodes);
        });
        Reflect.set(window, "FrakSetup", { config });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.head.innerHTML = "";
        document.body.innerHTML = "";
    });

    it("imports the version-pinned loader", () => {
        runShim();

        expect(events).toContain(`loader:${LOADER_URL}`);
        expect(events.filter((e) => e.startsWith("loader:"))).toHaveLength(1);
    });

    it("requests the loader before the early requests start and before any link is added", () => {
        document.body.innerHTML = "<frak-button-share></frak-button-share>";

        runShim();

        expect(events).toEqual([
            `loader:${LOADER_URL}`,
            "early",
            "link",
            "link",
        ]);
    });

    it("only imports the loader on a page without FrakSetup.config", () => {
        Reflect.set(window, "FrakSetup", {});
        document.body.innerHTML = "<frak-button-share></frak-button-share>";

        runShim();

        expect(startEarlyRequests).not.toHaveBeenCalled();
        expect(links()).toEqual([]);
        expect(events).toEqual([`loader:${LOADER_URL}`]);
    });

    it("starts the early requests with the page's config", () => {
        runShim();

        expect(startEarlyRequests).toHaveBeenCalledExactlyOnceWith(config);
    });

    it("preloads exactly the table's files for a component on a page that names its merchant", () => {
        document.body.innerHTML = "<frak-button-share></frak-button-share>";

        runShim();

        expect(links()).toEqual([
            {
                rel: "modulepreload",
                href: `${CDN}ButtonShare.a.js`,
                ep: true,
            },
            { rel: "modulepreload", href: `${CDN}jsx.b.js`, ep: true },
        ]);
    });

    it("preloads nothing when the page does not name its merchant", () => {
        startEarlyRequests.mockReturnValue(false);
        document.body.innerHTML = "<frak-button-share></frak-button-share>";

        runShim();

        expect(links()).toEqual([]);
        expect(events).toEqual([`loader:${LOADER_URL}`]);
    });

    it("preloads nothing for a component the page does not carry", () => {
        runShim();

        expect(startEarlyRequests).toHaveBeenCalledTimes(1);
        expect(links()).toEqual([]);
    });

    it("adds one link per file when two components share a dependency", () => {
        document.body.innerHTML =
            "<frak-button-share></frak-button-share><frak-other></frak-other>";

        runShim();

        expect(links().map((link) => link.href)).toEqual([
            `${CDN}ButtonShare.a.js`,
            `${CDN}jsx.b.js`,
            `${CDN}Other.c.js`,
        ]);
    });

    it("adds no link for a file the page already links", () => {
        document.head.innerHTML = `<link rel="modulepreload" href="${CDN}jsx.b.js">`;
        document.body.innerHTML = "<frak-button-share></frak-button-share>";

        runShim();

        expect(links().map((link) => link.href)).toEqual([
            `${CDN}jsx.b.js`,
            `${CDN}ButtonShare.a.js`,
        ]);
    });

    it("has already imported the loader when starting the early requests throws", () => {
        startEarlyRequests.mockImplementation(() => {
            throw new Error("boom");
        });
        document.body.innerHTML = "<frak-button-share></frak-button-share>";

        expect(runShim).toThrow("boom");

        expect(events).toEqual([`loader:${LOADER_URL}`]);
        expect(links()).toEqual([]);
    });
});
