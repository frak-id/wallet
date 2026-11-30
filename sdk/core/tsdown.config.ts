import fs from "node:fs";
import nodePolyfills from "@rolldown/plugin-node-polyfills";
import { defineConfig } from "tsdown";
import { postHogDefines } from "../../packages/dev-tooling/src/posthog.ts";

// Get the current version from package.json
const packageJson = JSON.parse(fs.readFileSync("./package.json", "utf8"));
const sdkVersion = packageJson.version;

const buildDefine = {
    // Beta and local builds carry no stage and report to the dev project.
    ...postHogDefines(process.env.STAGE === "production"),
    "process.env.SDK_VERSION": JSON.stringify(sdkVersion),
    // Default mobile deep-link scheme baked into the published NPM/CDN bundle.
    // In-monorepo dev consumers (listener-dev) override this via their own Vite `define`.
    "process.env.DEEP_LINK_SCHEME": JSON.stringify("frakwallet://"),
};

export default defineConfig([
    // NPM distribution (ESM + CJS)
    {
        entry: {
            index: "./src/index.ts",
            actions: "./src/actions/index.ts",
            bundle: "./src/bundle.ts",
            // Reward display logic — published as the tree-shakeable
            // `@frak-labs/core-sdk/rewards` subpath, kept out of the CDN IIFE
            // entry below so it never bloats the self-contained browser bundle.
            rewards: "./src/rewards/index.ts",
            // Proof-of-possession primitives — published as the tree-shakeable
            // `@frak-labs/core-sdk/identity` subpath. Signer-only: verification
            // lives in the backend's own IdentityProofService, which imports
            // the canonical message layout from here.
            identity: "./src/identity/index.ts",
        },
        format: ["esm", "cjs"],
        platform: "browser",
        target: "es2022",
        clean: true,
        minify: true,
        dts: true,
        // Ship sourcemaps with the published NPM build so integrators can debug
        // into the minified dist. The CDN IIFE intentionally stays mapless.
        sourcemap: true,
        outDir: "./dist",
        treeshake: {
            moduleSideEffects: false,
        },
        define: buildDefine,
        plugins: [nodePolyfills()],
    },
    // CDN distribution (IIFE)
    {
        entry: {
            bundle: "./src/bundle.ts",
        },
        format: "iife",
        globalName: "FrakSDK",
        platform: "browser",
        target: "es2022",
        clean: true,
        minify:
            process.env.STAGE === "production"
                ? { compress: { dropConsole: true } }
                : true,
        dts: false,
        outDir: "./cdn",
        deps: {
            alwaysBundle: [/.*/],
            onlyBundle: false,
        },
        treeshake: {
            moduleSideEffects: false,
        },
        outputOptions(options) {
            return {
                ...options,
                entryFileNames: "[name].js",
            };
        },
        define: buildDefine,
        plugins: [nodePolyfills()],
        // @noble/curves (the pure-JS signing fallback) is inlined here
        // rather than stubbed out: the IIFE format cannot code-split, so it
        // costs unconditional bundle weight, accepted deliberately so HTTP
        // merchants get a real, provable id instead of an unverifiable one.
    },
]);
