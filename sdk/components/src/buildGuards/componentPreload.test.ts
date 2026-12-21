import { describe, expect, it } from "vitest";
import { MERCHANT_ID_KEY } from "../../../core/src/config/merchantIdKey";
import { UUID_RE } from "../../../core/src/utils/uuid";
import {
    addComponentPreloads,
    type ChunkGraph,
    findUnresolvedReferences,
    type NamedChunkGraph,
    preloadFilesFor,
    shimPreloadsFor,
} from "./componentPreload";

const MERCHANT = { uuid: UUID_RE, storageKey: MERCHANT_ID_KEY };

const graph: ChunkGraph = {
    "loader.js": {
        imports: ["shared.js"],
        dynamicImports: [
            "Share.!~{1}~.js",
            "Wallet.!~{2}~.js",
            "Bare.!~{3}~.js",
        ],
    },
    "shared.js": { imports: [], dynamicImports: [] },
    "Share.!~{1}~.js": {
        imports: ["loader.js", "jsx.!~{4}~.js", "rewards.!~{5}~.js"],
        dynamicImports: ["qr.!~{8}~.js"],
    },
    "Wallet.!~{2}~.js": {
        imports: ["loader.js", "jsx.!~{4}~.js", "shared.js"],
        dynamicImports: [],
    },
    "Bare.!~{3}~.js": {
        imports: ["loader.js", "shared.js"],
        dynamicImports: [],
    },
    "jsx.!~{4}~.js": { imports: [], dynamicImports: [] },
    "rewards.!~{5}~.js": {
        imports: ["jsx.!~{4}~.js", "store.!~{6}~.js"],
        dynamicImports: [],
    },
    "store.!~{6}~.js": { imports: [], dynamicImports: [] },
    "qr.!~{8}~.js": { imports: [], dynamicImports: [] },
};

const loaderCode = [
    "const map={",
    'share:()=>import(\n/* webpackChunkName: "share" */\n"./Share.!~{1}~.js"),',
    'wallet:()=>import("./Wallet.!~{2}~.js"),',
    'bare:()=>import("./Bare.!~{3}~.js")};',
].join("\n");

const PAGE_ID = "0a799880-ba54-4276-a734-db8721911bab";

function runPreloads(
    code: string,
    sites: string[],
    page: PageState = { merchantId: PAGE_ID }
) {
    return appendedLinks(code, sites, page).map((link) => link.href);
}

type PageState = {
    merchantId?: string;
    storedId?: string;
    linked?: string[];
};

function appendedLinks(code: string, sites: string[], page: PageState) {
    const links: { rel: string; href: string; ep?: boolean }[] = [];
    const window = {
        FrakSetup: { config: { metadata: { merchantId: page.merchantId } } },
    };
    const sessionStorage = {
        getItem: (key: string) =>
            key === "frak-merchant-id" ? (page.storedId ?? null) : null,
    };
    const document = {
        createElement: () => ({ rel: "", href: "" }),
        querySelector: (selector: string) =>
            [...(page.linked ?? []), ...links.map((link) => link.href)].some(
                (href) => selector === `link[rel=modulepreload][href='${href}']`
            )
                ? {}
                : null,
        head: { append: (link: (typeof links)[number]) => links.push(link) },
    };
    const source = code
        .replaceAll("import.meta.url", '"https://cdn.test/sdk/loader.js"')
        .replaceAll("import(", "load(");
    new Function(
        "document",
        "window",
        "sessionStorage",
        "load",
        "remember",
        `${source};${sites.join(";")}`
    )(
        document,
        window,
        sessionStorage,
        () => Promise.resolve(),
        (id: string) => {
            page.storedId = id;
        }
    );
    return links;
}

describe("preloadFilesFor", () => {
    it("follows static imports transitively", () => {
        expect(preloadFilesFor(graph, "loader.js", "Share.!~{1}~.js")).toEqual(
            expect.arrayContaining(["jsx.!~{4}~.js", "store.!~{6}~.js"])
        );
    });

    it("lists each chunk once when two paths reach it", () => {
        const files = preloadFilesFor(graph, "loader.js", "Share.!~{1}~.js");
        expect(files.filter((file) => file.startsWith("jsx."))).toHaveLength(1);
    });

    it("leaves out the imported chunk itself", () => {
        expect(
            preloadFilesFor(graph, "loader.js", "Share.!~{1}~.js")
        ).not.toContain("Share.!~{1}~.js");
    });

    it("leaves out the loader and what the loader already imports", () => {
        expect(preloadFilesFor(graph, "loader.js", "Wallet.!~{2}~.js")).toEqual(
            ["jsx.!~{4}~.js"]
        );
    });

    it("leaves out chunks only reached through a dynamic import", () => {
        expect(
            preloadFilesFor(graph, "loader.js", "Share.!~{1}~.js")
        ).not.toContain("qr.!~{8}~.js");
    });

    it("is empty when every dependency is already loaded", () => {
        expect(preloadFilesFor(graph, "loader.js", "Bare.!~{3}~.js")).toEqual(
            []
        );
    });
});

describe("addComponentPreloads", () => {
    const result = addComponentPreloads(
        loaderCode,
        graph,
        "loader.js",
        MERCHANT
    );

    it("preloads a chunk's dependencies in the same expression as its import", () => {
        expect(result).toContain(
            '(__frakPreload(["./jsx.!~{4}~.js"]),import("./Wallet.!~{2}~.js"))'
        );
    });

    it("rewrites an import that carries a bundler comment", () => {
        expect(result).toMatch(
            /\(__frakPreload\(\[[^\]]*"\.\/rewards\.!~\{5\}~\.js"[^\]]*\]\),import\(\n\/\* webpackChunkName: "share" \*\/\n"\.\/Share\.!~\{1\}~\.js"\)\)/
        );
    });

    it("rewrites every import that has something to preload", () => {
        expect(result.match(/__frakPreload\(\[/g)).toHaveLength(2);
    });

    it("leaves an import with nothing to preload untouched", () => {
        expect(result).toContain('bare:()=>import("./Bare.!~{3}~.js")');
    });

    it("defines the helper once", () => {
        expect(result.match(/function __frakPreload/g)).toHaveLength(1);
    });

    it("adds no helper when no import needs one", () => {
        const only = addComponentPreloads(
            'a:()=>import("./Bare.!~{3}~.js")',
            {
                ...graph,
                "loader.js": {
                    ...graph["loader.js"],
                    dynamicImports: ["Bare.!~{3}~.js"],
                },
            },
            "loader.js",
            MERCHANT
        );
        expect(only).not.toContain("__frakPreload");
    });

    it("appends one modulepreload link per URL, resolved against the loader", () => {
        const hrefs = runPreloads(result, [
            '__frakPreload(["./jsx.js"])',
            '__frakPreload(["./jsx.js","./rewards.js"])',
        ]);
        expect(hrefs).toEqual([
            "https://cdn.test/sdk/jsx.js",
            "https://cdn.test/sdk/rewards.js",
        ]);
    });

    it("preloads when the SDK kept the merchant id in sessionStorage", () => {
        const hrefs = runPreloads(result, ['__frakPreload(["./jsx.js"])'], {
            storedId: PAGE_ID,
        });
        expect(hrefs).toEqual(["https://cdn.test/sdk/jsx.js"]);
    });

    it("skips a chunk an earlier import requested before the merchant was known", () => {
        const hrefs = runPreloads(
            result,
            [
                '__frakPreload(["./jsx.js"])',
                `remember("${PAGE_ID}")`,
                '__frakPreload(["./jsx.js","./rewards.js"])',
            ],
            {}
        );
        expect(hrefs).toEqual(["https://cdn.test/sdk/rewards.js"]);
    });

    it("adds no link for a file the page already links, such as the shim's", () => {
        const hrefs = runPreloads(
            result,
            ['__frakPreload(["./jsx.js","./rewards.js"])'],
            {
                merchantId: PAGE_ID,
                linked: ["https://cdn.test/sdk/jsx.js"],
            }
        );
        expect(hrefs).toEqual(["https://cdn.test/sdk/rewards.js"]);
    });

    it("flags each link as processed so es-module-shims does not fetch it again", () => {
        const links = appendedLinks(result, ['__frakPreload(["./jsx.js"])'], {
            merchantId: PAGE_ID,
        });
        expect(links).toEqual([
            {
                rel: "modulepreload",
                href: "https://cdn.test/sdk/jsx.js",
                ep: true,
            },
        ]);
    });

    it("preloads nothing when the page names no merchant", () => {
        const hrefs = runPreloads(result, ['__frakPreload(["./jsx.js"])'], {});
        expect(hrefs).toEqual([]);
    });

    it("preloads nothing when the page's merchant id is not a UUID", () => {
        const hrefs = runPreloads(result, ['__frakPreload(["./jsx.js"])'], {
            merchantId: "my-shop",
        });
        expect(hrefs).toEqual([]);
    });

    it("throws when a dynamic import has no matching site in the code", () => {
        expect(() =>
            addComponentPreloads(
                'a:()=>import("./Share.!~{1}~.js"),b:()=>import("./Wallet.!~{2}~.js")',
                graph,
                "loader.js",
                MERCHANT
            )
        ).toThrow(/Bare\.!~\{3\}~\.js/);
    });

    it("throws when the import is written in a shape the rewrite does not read", () => {
        expect(() =>
            addComponentPreloads(
                loaderCode.replace(
                    'import("./Wallet.!~{2}~.js")',
                    'import("./Wallet." + "!~{2}~.js")'
                ),
                graph,
                "loader.js",
                MERCHANT
            )
        ).toThrow(/Wallet\.!~\{2\}~\.js/);
    });

    it("throws when an import names a file that is not a chunk", () => {
        expect(() =>
            addComponentPreloads(
                `${loaderCode};import("./ghost.js")`,
                graph,
                "loader.js",
                MERCHANT
            )
        ).toThrow(/ghost\.js/);
    });

    it("throws when the loader imports no chunk dynamically", () => {
        expect(() =>
            addComponentPreloads(
                "const a=1;",
                {
                    "loader.js": { imports: [], dynamicImports: [] },
                },
                "loader.js",
                MERCHANT
            )
        ).toThrow(/nothing to preload/);
    });
});

describe("findUnresolvedReferences", () => {
    it("reports a file reference that no emitted file answers to", () => {
        expect(
            findUnresolvedReferences(
                'a(["./jsx.Ab12.js","./gone.!~{4}~.js"]),import("./Share.Cd34.js")',
                ["jsx.Ab12.js", "Share.Cd34.js"]
            )
        ).toEqual(["gone.!~{4}~.js"]);
    });

    it("reports nothing when every reference is emitted", () => {
        expect(
            findUnresolvedReferences("import(`./Share.Cd34.js`)", [
                "Share.Cd34.js",
            ])
        ).toEqual([]);
    });
});

describe("shimPreloadsFor", () => {
    const NAMES = { "frak-button-share": "Share" };
    const chunk = (
        name: string,
        imports: string[] = [],
        dynamicImports: string[] = []
    ) => ({ name, imports, dynamicImports });
    const chunks: NamedChunkGraph = {
        "loader.js": chunk(
            "loader",
            ["shared.js"],
            ["Share.a.js", "Wallet.b.js"]
        ),
        "shared.js": chunk("shared"),
        "Share.a.js": chunk("Share", ["loader.js", "jsx.c.js", "rewards.d.js"]),
        "Wallet.b.js": chunk("Wallet", ["loader.js", "shared.js"]),
        "jsx.c.js": chunk("jsx"),
        "rewards.d.js": chunk("rewards", ["jsx.c.js"]),
    };

    it("lists the chunk first, then its static dependencies, never the loader", () => {
        const [first, ...rest] = shimPreloadsFor(chunks, "loader.js", NAMES)[
            "frak-button-share"
        ];
        expect(first).toBe("Share.a.js");
        expect(rest.sort()).toEqual(["jsx.c.js", "rewards.d.js"]);
    });

    it("leaves out what the loader already imports", () => {
        const files = shimPreloadsFor(chunks, "loader.js", NAMES)[
            "frak-button-share"
        ];
        expect(files).not.toContain("shared.js");
        expect(files).not.toContain("loader.js");
    });

    it("lists one entry per named component and nothing else", () => {
        expect(
            Object.keys(
                shimPreloadsFor(chunks, "loader.js", {
                    ...NAMES,
                    "frak-wallet": "Wallet",
                })
            )
        ).toEqual(["frak-button-share", "frak-wallet"]);
    });

    it("throws when no chunk has the name", () => {
        expect(() =>
            shimPreloadsFor(chunks, "loader.js", {
                "frak-button-share": "Missing",
            })
        ).toThrow(/expected one chunk named "Missing", found 0/);
    });

    it("throws when two chunks share the name", () => {
        expect(() =>
            shimPreloadsFor(
                { ...chunks, "Share.z.js": chunk("Share") },
                "loader.js",
                NAMES
            )
        ).toThrow(/found 2/);
    });

    it("throws when the loader does not import the chunk", () => {
        expect(() =>
            shimPreloadsFor(
                { ...chunks, "loader.js": chunk("loader", ["shared.js"]) },
                "loader.js",
                NAMES
            )
        ).toThrow(/loader.js does not import Share.a.js/);
    });
});
