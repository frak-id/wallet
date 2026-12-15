import { defineConfig } from "tsdown";
import { cdnMinify, sdkVersion } from "./tsdown.shared.ts";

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
    outDir: "./cdn",
    deps: { alwaysBundle: [/.*/] },
    define: {
        "process.env.SDK_VERSION": JSON.stringify(sdkVersion),
    },
    outputOptions(options) {
        return { ...options, entryFileNames: "[name].js" };
    },
});
