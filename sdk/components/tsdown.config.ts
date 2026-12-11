import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import nodePolyfills from "@rolldown/plugin-node-polyfills";
import {
    compile,
    cssFileFilter,
    getSourceFromVirtualCssFile,
    processVanillaFile,
    virtualCssFileFilter,
} from "@vanilla-extract/integration";
import { transform as transformCss } from "lightningcss";
import type { Plugin } from "rolldown";
import { defineConfig } from "tsdown";
import { LIGHTNINGCSS_TARGETS } from "../../packages/dev-tooling/src/es-version.ts";
import { MERCHANT_ID_KEY } from "../core/src/config/merchantIdKey.ts";
import { UUID_RE } from "../core/src/utils/uuid.ts";
import {
    addComponentPreloads,
    findUnresolvedReferences,
} from "./src/buildGuards/componentPreload.ts";
import {
    extractExpectedTags,
    findMissingRegistrations,
} from "./src/buildGuards/componentRegistrations.ts";

/**
 * Vanilla Extract inline plugin for Web Components.
 *
 * Compiles .css.ts files and resolves .vanilla.css virtual imports
 * as JS modules exporting the CSS as a `cssSource` string.
 * Components inject this string at runtime via styleManager. The string skips
 * Vite's CSS pipeline, so it is prefixed here for the shared browser floor.
 */
function vanillaExtractInlinePlugin(): Plugin {
    const cwd = process.cwd();
    const isProduction = process.env.NODE_ENV === "production";
    const identOption = isProduction ? "short" : "debug";
    const cssMap = new Map<string, string>();

    return {
        name: "vanilla-extract-inline",

        buildStart() {
            cssMap.clear();
        },

        async transform(_code, id) {
            if (!cssFileFilter.test(id)) {
                return null;
            }

            const [filePath] = id.split("?");
            const { source, watchFiles } = await compile({
                filePath,
                cwd,
                identOption,
            });

            for (const file of watchFiles) {
                this.addWatchFile(file);
            }

            const output = await processVanillaFile({
                source,
                filePath,
                identOption,
            });

            // Rewrite side-effect `.vanilla.css` imports into named imports so
            // each component's <style> carries only its own rules. Reset/theme/
            // sprinkles are injected once globally via `sharedBaseCss.css.ts`
            // (see loader.ts and useLightDomStyles), so those imports are
            // dropped everywhere else — re-emitting them breaks cascade order.
            const isSharedBaseFile = filePath.endsWith("/sharedBaseCss.css.ts");
            const sharedCssRe =
                /\/(reset|theme|sprinkles|sharedBaseCss)\.css\.ts\.vanilla\.css/;
            let counter = 0;
            const cssImportNames: string[] = [];
            const rewritten = output
                .replace(/export (?:const|var|let) cssSource[^;]*;/g, "")
                .replace(
                    /import ['"]([^'"]+\.vanilla\.css[^'"]*)['"];?/g,
                    (_match, specifier) => {
                        if (!isSharedBaseFile && sharedCssRe.test(specifier)) {
                            return "";
                        }
                        const name = `__veCss${counter++}`;
                        cssImportNames.push(name);
                        return `import { cssSource as ${name} } from "${specifier}";`;
                    }
                );

            // Concatenate all CSS chunks and export as cssSource
            const cssExport =
                cssImportNames.length > 0
                    ? `\nexport const cssSource = ${cssImportNames.join(" + ")};`
                    : "";

            return {
                code: rewritten + cssExport,
                map: { mappings: "" },
            };
        },

        async resolveId(id) {
            if (!virtualCssFileFilter.test(id)) {
                return null;
            }

            const { fileName, source } = await getSourceFromVirtualCssFile(id);

            const virtualId = `\0ve-inline:${fileName.replace(/\.css$/, ".js")}`;
            cssMap.set(virtualId, source);
            return virtualId;
        },

        load(id) {
            if (!id.startsWith("\0ve-inline:")) {
                return null;
            }

            const css = cssMap.get(id);
            if (css === undefined) {
                return null;
            }

            const prefixed = transformCss({
                filename: id,
                code: Buffer.from(css),
                targets: LIGHTNINGCSS_TARGETS,
            }).code.toString();

            const escaped = prefixed
                .replace(/\\/g, "\\\\")
                .replace(/`/g, "\\`")
                .replace(/\$/g, "\\$");

            return {
                code: `export const cssSource = \`${escaped}\`;`,
                map: { mappings: "" },
            };
        },
    };
}

/**
 * Fail the build when a component's `customElements.define` is missing from the
 * emitted output.
 *
 * The registration lives in a side-effect-only module, so a bundler that
 * believes the package is side-effect-free drops it — and the failure is
 * invisible, since undefined elements are hidden by the loader's own FOUCE
 * rule. The unit suite runs against `src`, where the call is intact, so only a
 * check on the artifact catches it. See
 * `src/buildGuards/componentRegistrations.ts`.
 */
function assertComponentRegistrations(): Plugin {
    return {
        name: "frak:assert-component-registrations",
        async writeBundle(
            outputOptions: { dir?: string },
            bundle: Record<string, { type: string; code?: string }>
        ) {
            const componentIndexes = await readdir(
                new URL("./src/components", import.meta.url),
                { withFileTypes: true }
            );

            const expectedTags: string[] = [];
            for (const entry of componentIndexes) {
                if (!entry.isDirectory()) continue;
                const indexPath = new URL(
                    `./src/components/${entry.name}/index.ts`,
                    import.meta.url
                );
                const source = await readFile(indexPath, "utf-8").catch(
                    () => ""
                );
                expectedTags.push(...extractExpectedTags(source));
            }

            if (expectedTags.length === 0) {
                throw new Error(
                    "[assert-component-registrations] No registerWebComponent() call found in src/components/*/index.ts — the guard cannot verify the bundle."
                );
            }

            const chunks = Object.values(bundle)
                .filter((output) => output.type === "chunk")
                .map((output) => output.code ?? "");

            const missing = findMissingRegistrations(expectedTags, chunks);
            if (missing.length > 0) {
                throw new Error(
                    `[assert-component-registrations] ${missing.length} component(s) are never registered in ${outputOptions.dir}: ${missing.join(", ")}.\n` +
                        "customElements.define will never run for them, and the loader's FOUCE rule hides undefined elements, so they will silently render nothing.\n" +
                        "Most likely cause: a `sideEffects` entry in package.json no longer covers the component entrypoints."
                );
            }

            console.log(
                `[assert-component-registrations] ${expectedTags.length} component registrations present in ${outputOptions.dir}`
            );
        },
    };
}

/**
 * Make the loader fetch a component chunk's static dependencies together with
 * the chunk. Runs before the minifier; throws when an import site or a final
 * file name does not match. See `src/buildGuards/componentPreload.ts`.
 */
function preloadComponentChunks(): Plugin {
    let rewroteLoader = false;
    return {
        name: "frak:preload-component-chunks",
        buildStart() {
            rewroteLoader = false;
        },
        renderChunk(code, chunk, _outputOptions, meta) {
            if (!chunk.isEntry || chunk.name !== "loader") {
                return null;
            }
            rewroteLoader = true;
            return addComponentPreloads(code, meta.chunks, chunk.fileName, {
                uuid: UUID_RE,
                storageKey: MERCHANT_ID_KEY,
            });
        },
        generateBundle(_outputOptions, bundle) {
            const loader = bundle["loader.js"];
            if (!rewroteLoader || loader?.type !== "chunk") {
                throw new Error(
                    "[preload-component-chunks] loader.js was never rewritten, so no component preloads its dependencies."
                );
            }
            const unresolved = findUnresolvedReferences(
                loader.code,
                Object.keys(bundle)
            );
            if (unresolved.length > 0) {
                throw new Error(
                    `[preload-component-chunks] loader.js references files that are not emitted: ${unresolved.join(", ")}.`
                );
            }
        },
    };
}

function emptyLoaderCssPlugin() {
    return {
        name: "empty-loader-css",
        generateBundle(this: {
            emitFile: (file: {
                type: "asset";
                fileName: string;
                source: string;
            }) => void;
        }) {
            this.emitFile({
                type: "asset",
                fileName: "loader.css",
                source: "",
            });
        },
    };
}

const preactJsxRuntime = new URL(import.meta.resolve("preact/jsx-runtime"))
    .pathname;

const preactCompatAlias: Record<string, string> = {
    react: "preact/compat",
    "react-dom": "preact/compat",
    "react/jsx-runtime": "preact/jsx-runtime",
    "react/jsx-dev-runtime": "preact/jsx-runtime",
    "preact/jsx-runtime": preactJsxRuntime,
};

// The shim (`src/components.ts`) pins the CDN loader to this exact version,
// so jsDelivr serves it `immutable` instead of the 7-day floating-tag TTL.
const packageJson = JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8")
) as { version: string };
const sdkVersion = packageJson.version;

const cdnMinify =
    process.env.STAGE === "production"
        ? { compress: { dropConsole: true } }
        : true;

export default defineConfig([
    {
        entry: {
            ambassador: "./src/components/Ambassador/index.ts",
            buttonShare: "./src/components/ButtonShare/index.ts",
            buttonWallet: "./src/components/ButtonWallet/index.ts",
            openInApp: "./src/components/OpenInAppButton/index.ts",
            postPurchase: "./src/components/PostPurchase/index.ts",
            banner: "./src/components/Banner/index.ts",
            rewardReminder: "./src/components/RewardReminder/index.ts",
            "i18n/defaults": "./src/i18n/defaults.ts",
        },
        format: ["esm"],
        platform: "browser",
        target: "es2022",
        clean: true,
        dts: true,
        outDir: "./dist",
        alias: preactCompatAlias,
        deps: { alwaysBundle: [/design-system/, /rewards/] },
        plugins: [
            vanillaExtractInlinePlugin(),
            nodePolyfills(),
            assertComponentRegistrations(),
        ],
    },
    {
        entry: { loader: "./src/bootstrap/loader.ts" },
        format: "esm",
        platform: "browser",
        target: "es2022",
        clean: true,
        minify: cdnMinify,
        dts: false,
        outDir: "./cdn",
        deps: { alwaysBundle: [/.*/] },
        alias: preactCompatAlias,
        // NOTE: no `treeshake.moduleSideEffects` override here — the package
        // manifest's `sideEffects` allowlist is the single authority, and a
        // blanket override would mask a manifest that misses a component
        // entrypoint. `assertComponentRegistrations` guards that.
        define: {
            "process.env.SDK_VERSION": JSON.stringify(sdkVersion),
        },
        outputOptions(options) {
            return {
                ...options,
                entryFileNames: "[name].js",
                chunkFileNames: "[name].[hash].js",
            };
        },
        plugins: [
            vanillaExtractInlinePlugin(),
            nodePolyfills(),
            emptyLoaderCssPlugin(),
            preloadComponentChunks(),
            assertComponentRegistrations(),
        ],
    },
    {
        // A classic `<script>`: an ESM bundle's top-level names would land in the page's global scope.
        entry: { components: "./src/components.ts" },
        format: "iife",
        platform: "browser",
        target: "es2022",
        minify: cdnMinify,
        dts: false,
        outDir: "./cdn",
        deps: { alwaysBundle: [/.*/] },
        define: {
            "process.env.SDK_VERSION": JSON.stringify(sdkVersion),
        },
        outputOptions(options) {
            return { ...options, entryFileNames: "[name].js" };
        },
    },
]);
