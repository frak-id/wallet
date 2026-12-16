import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "tsdown";
import {
    SHIM_PRELOADS_FILE,
    type ShimPreloads,
} from "./src/buildGuards/componentPreload.ts";
import { cdnMinify, sdkVersion } from "./tsdown.shared.ts";
import { assertShimOutput } from "./tsdown.shim-output.ts";

const outDir = "./cdn";
const cdnDir = new URL(outDir, import.meta.url).pathname;

/** The loader build's table; it names only files that build emitted, so a missing one means it is stale or gone. */
function readShimPreloads(): ShimPreloads {
    let raw: string;
    try {
        raw = readFileSync(`${cdnDir}/${SHIM_PRELOADS_FILE}`, "utf8");
    } catch {
        throw new Error(
            `[shim-preloads] ${SHIM_PRELOADS_FILE} is missing from ${cdnDir}: build the loader first (\`tsdown\`), then the shim.`
        );
    }
    const table: ShimPreloads = JSON.parse(raw);
    const gone = Object.values(table)
        .flat()
        .filter((file) => !existsSync(`${cdnDir}/${file}`));
    if (gone.length > 0) {
        throw new Error(
            `[shim-preloads] ${SHIM_PRELOADS_FILE} names files ${cdnDir} does not hold: ${gone.join(", ")}. Build the loader again (\`tsdown\`).`
        );
    }
    return table;
}

// A classic `<script>`: an ESM bundle's top-level names would land in the page's global scope.
// tsdown cleans outDir by default; this run follows the loader's, which owns cdn/.
export default defineConfig({
    entry: { components: "./src/components.ts" },
    clean: false,
    format: "iife",
    platform: "browser",
    target: "es2022",
    minify: cdnMinify,
    dts: false,
    outDir,
    deps: { alwaysBundle: [/.*/] },
    define: {
        "process.env.SDK_VERSION": JSON.stringify(sdkVersion),
        __FRAK_SHIM_PRELOADS__: JSON.stringify(readShimPreloads()),
    },
    outputOptions(options) {
        return { ...options, entryFileNames: "[name].js" };
    },
    plugins: [
        {
            name: "frak:assert-shim-output",
            generateBundle(_options, bundle) {
                const shim = bundle["components.js"];
                if (shim?.type !== "chunk") {
                    throw new Error(
                        "[shim-output] components.js was not emitted."
                    );
                }
                assertShimOutput(shim.code, sdkVersion);
            },
        },
    ],
});
