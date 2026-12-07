import { relative } from "node:path";
import process from "node:process";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type UserConfig } from "vite";
import removeConsole from "vite-plugin-remove-console";
import {
    assertBundleEsVersion,
    assertEagerBundleBudget,
    blockchainVendorChunkGroup,
    getSandboxEnv,
    getSstResource,
    inlineFontFaces,
    lightningCssConfig,
    onwarn,
    postHogDefines,
    postHogSourceMaps,
    reactVendorChunkGroup,
} from "../../packages/dev-tooling/index.ts";
import businessPackage from "./package.json" with { type: "json" };
import type { SupportedLang } from "./src/i18n/config";
import { localePreloadScript } from "./src/i18n/preloadScript";

/** The embedded SDK reads `POSTHOG_*`: left undefined, so only the dashboard's own client sends. */
function businessPostHogDefines(stage: string | undefined) {
    const defines = postHogDefines(stage);
    return {
        "process.env.POSTHOG_HOST": "undefined",
        "process.env.POSTHOG_TOKEN": "undefined",
        "process.env.BUSINESS_POSTHOG_HOST":
            defines["process.env.POSTHOG_HOST"] ?? "undefined",
        "process.env.BUSINESS_POSTHOG_TOKEN":
            defines["process.env.POSTHOG_TOKEN"] ?? "undefined",
    };
}

const isSandbox = !!process.env.ATELIER_SANDBOX_ID;
const isProd = process.env.NODE_ENV === "production";
// Query-persister buster, exception `release` and source-map upload version.
const appVersion = process.env.COMMIT_HASH || businessPackage.version;

// Warn-only gzip reference for the eager boot JS closure (login screen).
const EAGER_JS_BUDGET_GZIP = 230 * 1024;

const TANSTACK_VENDOR = /node_modules[\\/]@tanstack/;
const UI_VENDOR =
    /node_modules[\\/](@radix-ui|@floating-ui|lucide-react|react-hook-form)/;

const restrictedSection = (module: string, routes: string) =>
    new RegExp(
        String.raw`[\\/]src[\\/](?:module[\\/]${module}[\\/]|routes[\\/]_restricted[\\/](?:m[\\/]\$merchantId[\\/])?(?:${routes})(?:\.|[\\/]))`
    );
const INTERNAL =
    /[\\/]src[\\/](?:module[\\/]internal[\\/]|routes[\\/]_restricted[\\/]internal(?:\.|[\\/]))/;
const restrictedSections = [
    {
        name: "feature-dashboard",
        // These two merchant routes render the stores page and its wizard.
        test: restrictedSection(
            "dashboard",
            String.raw`dashboard|merchant[\\/](?:new|funding)`
        ),
    },
    {
        name: "feature-campaigns",
        test: restrictedSection("campaigns", "campaigns"),
    },
    {
        name: "feature-members",
        test: restrictedSection("members", "members|push"),
    },
    {
        name: "feature-merchant",
        test: restrictedSection(
            "merchant",
            String.raw`merchant(?![\\/](?:new|funding)\.)`
        ),
    },
    {
        name: "feature-settings",
        test: restrictedSection("settings", "settings"),
    },
];
const SECTION_CHUNKS = new Set(restrictedSections.map(({ name }) => name));
const ANY_SECTION = new RegExp(
    restrictedSections.map(({ test }) => test.source).join("|")
);
const sectionOf = (id: string) =>
    restrictedSections.find(({ test }) => test.test(id))?.name;

type ModuleGraph = {
    getModuleInfo(id: string): {
        isEntry: boolean;
        importers: readonly string[];
        dynamicImporters: readonly string[];
    } | null;
};

/** Whether a page outside the module's section (admin aside) statically reaches it. */
function reachedOutsideSection(id: string, graph: ModuleGraph) {
    const owner = sectionOf(id);
    const seen = new Set([id]);
    for (const current of seen) {
        const info = graph.getModuleInfo(current);
        if (!info) continue;
        const isRoot = info.isEntry || info.dynamicImporters.length > 0;
        if (isRoot && sectionOf(current) !== owner && !INTERNAL.test(current)) {
            return true;
        }
        for (const importer of info.importers) seen.add(importer);
    }
    return false;
}

type BuiltChunk = { type: string; name?: string; modules?: object };

function chunkOfModule(bundle: Record<string, BuiltChunk>) {
    const chunkOf = new Map<string, string>();
    for (const out of Object.values(bundle)) {
        if (out.type !== "chunk" || !out.name || !out.modules) continue;
        for (const id of Object.keys(out.modules)) chunkOf.set(id, out.name);
    }
    return chunkOf;
}

/** Fails the build when a section chunk is imported from outside its section, so pages outside it load it too. */
function assertSectionsIsolated(): Plugin {
    return {
        name: "assert-sections-isolated",
        apply: "build",
        generateBundle(_options, bundle) {
            const chunkOf = chunkOfModule(bundle);
            const path = (id: string) => relative(process.cwd(), id);
            const leaks: string[] = [];
            for (const [id, from] of chunkOf) {
                if (from === "feature-internal") continue;
                for (const dep of this.getModuleInfo(id)?.importedIds ?? []) {
                    const to = chunkOf.get(dep);
                    if (to && to !== from && SECTION_CHUNKS.has(to)) {
                        leaks.push(
                            `  ${path(id)} (${from}) imports ${path(dep)} (${to})`
                        );
                    }
                }
            }
            if (leaks.length === 0) return;
            this.error(
                `A section chunk is imported from outside its section, so pages outside it load it too. reachedOutsideSection() in vite.config.ts missed these imports:\n${leaks.join("\n")}`
            );
        },
    };
}

/** Puts `localePreloadScript` right after index.html's charset, pointed at this build's locale chunks. */
function preloadLocale(): Plugin {
    return {
        name: "preload-locale",
        apply: "build",
        transformIndexHtml: {
            order: "post",
            handler(html, ctx) {
                const chunkOf = (lang: SupportedLang) => {
                    const chunk = Object.values(ctx.bundle ?? {}).find(
                        (c) =>
                            c.type === "chunk" &&
                            c.facadeModuleId?.endsWith(
                                `locales/${lang}/index.ts`
                            )
                    );
                    if (!chunk)
                        throw new Error(`No chunk for the ${lang} locale`);
                    return chunk.fileName;
                };
                const script = localePreloadScript({
                    en: chunkOf("en"),
                    fr: chunkOf("fr"),
                });
                // After the charset, which must stay within the first 1024 bytes.
                const charset = '<meta charset="utf-8">';
                if (!html.includes(charset)) {
                    throw new Error(`index.html lost its ${charset}`);
                }
                return html.replace(
                    charset,
                    `${charset}<script>${script}</script>`
                );
            },
        },
    };
}

// `tags: ["$initial"]` on `app-shell` limits it to modules statically
// reachable from the entry; without it, bootstrap/lazy-shared modules leak
// into feature chunks and force the entry to static-import them.
function buildChunkGroups() {
    return [
        // Vendor split — stable libraries first for long-term browser cache.
        { ...reactVendorChunkGroup, priority: 40 },
        // Vendor groups are `$initial`-tagged so a library only lazy routes use
        // (react-hook-form, table-core, most of Radix) is not pulled eager just
        // for sharing a vendor name; the `*-lazy` siblings catch the rest.
        {
            name: "tanstack-vendor",
            test: TANSTACK_VENDOR,
            tags: ["$initial"] as "$initial"[],
            priority: 32,
            minShareCount: 1,
        },
        // The `*-lazy` groups must stay below `app-shell`, like
        // blockchain-vendor: above it, a boot module a lazy package imports
        // lands in the lazy chunk and drags that chunk into the eager closure.
        // And above the app's lazy groups, or those absorb the vendor code
        // into a chunk whose hash changes with every app release.
        {
            name: "tanstack-vendor-lazy",
            test: TANSTACK_VENDOR,
            priority: 25,
            minShareCount: 1,
        },
        // Must stay *below* `app-shell`: a higher priority buckets the eager
        // `__vitePreload` helper here and drags this ~48 KB chunk into the
        // eager closure.
        { ...blockchainVendorChunkGroup, priority: 25 },
        // `@radix-ui/react-collection` alone, above `ui-vendor` so it claims
        // the package first. Its `OrderedDict extends Map` declares a
        // `toSorted` method es-check reads as `Array.prototype.toSorted`;
        // isolating it keeps the exemption off the rest of `ui-vendor`, where
        // a genuine above-floor call would be masked.
        {
            name: "radix-collection",
            test: /node_modules[\\/]@radix-ui[\\/]react-collection[\\/]/,
            priority: 32,
            minShareCount: 1,
        },
        {
            name: "ui-vendor",
            test: UI_VENDOR,
            tags: ["$initial"] as "$initial"[],
            priority: 30,
            minShareCount: 1,
        },
        {
            name: "ui-vendor-lazy",
            test: UI_VENDOR,
            priority: 25,
            minShareCount: 1,
        },
        {
            name: "i18n-vendor-lazy",
            test: /node_modules[\\/](?:react-i18next|i18next)/,
            priority: 25,
            minShareCount: 1,
        },
        {
            name: "utils-vendor",
            test: /node_modules[\\/](date-fns|radash)/,
            priority: 28,
            minShareCount: 1,
        },
        {
            // Full country dataset (~44 KB) from the campaign flow — own
            // immutable chunk for caching, kept out of the churning `common`.
            name: "countries-vendor",
            test: /node_modules[\\/]countries-list/,
            priority: 27,
            minShareCount: 1,
        },
        // Eager catch-all: everything statically reachable from the entry.
        // No dedicated `design-system` bucket: a group outranking app-shell
        // forces design-system's lazy-only components eager.
        {
            name: "app-shell",
            tags: ["$initial"] as "$initial"[],
            priority: 26,
            minShareCount: 1,
        },
        // Shared LAZY auth code (login methods, verify-email, invite) and what it
        // imports, apart from `common-lazy` so the login screen does not fetch
        // the dashboard's shared viem and countries code with it.
        {
            name: "auth-lazy",
            test: /[\\/]src[\\/]module[\\/]auth[\\/]/,
            priority: 24,
            minShareCount: 2,
            minSize: 0,
        },
        // The logo shared by the login screen and the guides, on its own so
        // the login screen does not fetch the guides' chunk and its Radix code.
        {
            name: "logo",
            test: /[\\/]logo-frak\.svg$/,
            priority: 25,
            minShareCount: 1,
        },
        // The public video guides. Above `common-lazy` and the feature groups,
        // so the components they share with the dashboard (Tiles, Tabs, Dialog,
        // LinkButton) land here instead of pulling `feature-internal` and
        // `common-lazy`, with viem and the country list, into a video page.
        {
            name: "feature-guide",
            test: /[\\/]src[\\/](?:module[\\/]tutorial[\\/]|routes[\\/]guide(?:\.|_))/,
            priority: 24,
            minShareCount: 1,
        },
        // Shared LAZY app machinery used by 2+ features. Sits above the
        // feature groups so a shared module isn't swept into whichever feature
        // matches its importer first. `forms` must NOT sit in `feature-login`:
        // restricted pages import it. Shared `auth` code is in `auth-lazy`.
        {
            name: "common-lazy",
            test: /[\\/]src[\\/]module[\\/](?:common|forms)[\\/]/,
            priority: 23,
            minShareCount: 2,
            minSize: 0,
        },
        // Per-feature LAZY chunks: route `?tsr-split=` component modules plus
        // their `src/module/<name>/` code. Only `component` bodies are lazy — a
        // route's `beforeLoad`/top-level imports always stay in `$initial`.
        // `feature-login` covers the pre-auth surface (login, invite,
        // verify-email); shared code is in `auth-lazy` and `common-lazy`.
        {
            name: "feature-login",
            test: /[\\/]src[\\/](?:module[\\/]login[\\/]|routes[\\/](?:login|invite|verify-email)(?:\.|[\\/]))/,
            priority: 21,
            minShareCount: 1,
        },
        // The image cropper, loaded on the first image drop. Above
        // `feature-merchant`, which would otherwise take the dialog module.
        {
            name: "image-crop-lazy",
            test: /node_modules[\\/](?:react-easy-crop|normalize-wheel)[\\/]|[\\/]src[\\/]module[\\/]merchant[\\/]component[\\/]ImageCropDialog[\\/]/,
            priority: 22,
            minShareCount: 1,
        },
        // Above the section groups, whose recursive capture would otherwise claim shared workspace code.
        {
            name: "ds-lazy",
            test: /(?:packages[\\/](?:design-system|app-essentials)|sdk[\\/][^\\/]+)[\\/]src[\\/](?!components[\\/](?:charts|FunnelChart)[\\/])/,
            priority: 22,
            minShareCount: 2,
            minSize: 0,
        },
        {
            name: "charts-lazy",
            test: /node_modules[\\/](?:motion|framer-motion|motion-dom|motion-utils|d3-[^\\/]+|internmap|delaunator|robust-predicates|@visx)[\\/]|packages[\\/]design-system[\\/]src[\\/]components[\\/](?:charts|FunnelChart)[\\/]/,
            priority: 21,
            minShareCount: 1,
        },
        {
            name: (id: string, graph: ModuleGraph) =>
                reachedOutsideSection(id, graph) ? "restricted-shared" : null,
            test: ANY_SECTION,
            priority: 21,
            minShareCount: 1,
        },
        ...restrictedSections.map(({ name, test }) => ({
            name,
            test,
            priority: 20,
            minShareCount: 1,
        })),
        // Platform-admin tools: merchants never load them. Below the shared and
        // section groups, so it only captures code no merchant page imports.
        {
            name: "feature-internal",
            test: INTERNAL,
            priority: 19,
            minShareCount: 1,
        },
        {
            name: "feature-restricted",
            test: /[\\/]src[\\/]routes[\\/]_restricted(?:\.|[\\/])/,
            priority: 18,
            minShareCount: 1,
        },
        {
            name: "common",
            priority: 10,
        },
    ];
}

export default defineConfig(async () => {
    const sandboxEnv = await getSandboxEnv();

    return {
        css: lightningCssConfig,
        plugins: [
            tanstackRouter({
                routesDirectory: "./src/routes",
                generatedRouteTree: "./src/routeTree.gen.ts",
                routeFileIgnorePattern: "test|\\.css\\.ts$",
                autoCodeSplitting: true,
            }),
            viteReact(),
            vanillaExtractPlugin(),
            ...(isProd ? [removeConsole()] : []),
            preloadLocale(),
            inlineFontFaces({
                cssFiles: ["public/fonts/inter.css"],
                preload: ["/fonts/inter-latin.woff2"],
            }),
            assertEagerBundleBudget({
                budgetGzip: EAGER_JS_BUDGET_GZIP,
                enforce: false,
            }),
            // No `build.target` pin: JS keeps vite's default (safari16.4)
            // while CSS compiles at 15.4 via lightningCssConfig. The 15.4
            // floor comes from wallet traffic this dashboard does not serve,
            // and pinning to it costs ~14 KB gz of class-field lowering.
            assertBundleEsVersion({
                subdir: "assets",
                // @radix-ui/react-collection defines `toSorted` on its own
                // `OrderedDict extends Map`, not `Array.prototype`; es-check
                // matches property names without receiver analysis.
                ignore: {
                    features: "ArrayToSorted",
                    in: "radix-collection",
                },
            }),
            assertSectionsIsolated(),
            ...postHogSourceMaps({
                stage: getSstResource("STAGE"),
                releaseName: "frak-business",
                releaseVersion: appVersion,
            }),
        ],
        resolve: {
            tsconfigPaths: true,
            // Prefer production exports for smaller bundles when building
            conditions:
                process.env.NODE_ENV === "production"
                    ? ["production", "default"]
                    : ["development"],
        },
        // Replace some env variable when it's needed
        define: {
            "process.env.STAGE": JSON.stringify(getSstResource("STAGE")),
            "process.env.FRAK_WALLET_URL": JSON.stringify(
                sandboxEnv.walletUrl ?? getSstResource("FRAK_WALLET_URL")
            ),
            "process.env.BACKEND_URL": JSON.stringify(
                sandboxEnv.backendUrl ?? getSstResource("BACKEND_URL")
            ),
            "process.env.ERPC_URL": JSON.stringify(getSstResource("ERPC_URL")),
            ...businessPostHogDefines(getSstResource("STAGE")),
            "process.env.DRPC_API_KEY": JSON.stringify(
                getSstResource("DRPC_API_KEY")
            ),
            "process.env.NEXUS_RPC_SECRET": JSON.stringify(
                getSstResource("NEXUS_RPC_SECRET")
            ),
            "process.env.FUNDING_ON_RAMP_URL": JSON.stringify(
                getSstResource("FUNDING_ON_RAMP_URL")
            ),
            "process.env.APP_VERSION": JSON.stringify(appVersion),
            // Not placing mongo or session encryption key, that's only server side normally
        },
        build: {
            rolldownOptions: {
                experimental: {
                    // Lazy-evaluate barrel re-exports: without this, one named
                    // import from a workspace barrel pulls the barrel's other
                    // re-exports (and their viem imports) into the eager chunk.
                    lazyBarrel: true,
                },
                output: {
                    codeSplitting: {
                        minShareCount: 2,
                        groups: buildChunkGroups(),
                    },
                },
                onwarn,
            },
        },
        server: {
            port: 3001,
            host: isSandbox ? "0.0.0.0" : "localhost",
            allowedHosts: isSandbox ? true : undefined,
        },
    } satisfies UserConfig;
});
