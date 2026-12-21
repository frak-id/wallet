import type { KnipConfig } from "knip";

const config: KnipConfig = {
    // plugins/ holds PHP plugins, not a JS workspace; knip reads no .gitignore there,
    // so gitignored dev trees (prestashop/.cache ships JS tests) would leak in.
    ignore: ["**/*.d.ts", "plugins/**"],
    // System tools a script shells out to, not npm packages.
    ignoreBinaries: ["dot", "jq"],
    workspaces: {
        ".": {
            entry: ["infra/*.ts"],
            project: "infra/**/*.ts",
        },
        "example/vanilla-js": {
            // Entries listed by hand: loading vite.config.ts needs a built SDK, and
            // the ambassador*.html pages boot src/ambassador.ts.
            entry: ["vite.config.ts", "src/main.ts", "src/ambassador.ts"],
            project: ["src/**/*.ts"],
            vite: false,
        },
        "example/referral-demo": {
            // Vite PWA booted by index.html; scripts/ holds the snapshot CLI.
            entry: ["scripts/*.ts"],
            project: [
                "src/**/*.{ts,tsx}",
                "scripts/**/*.ts",
                "vite-plugins/**/*.ts",
            ],
        },
        "example/lisez-demo": {
            entry: ["scripts/*.ts"],
            project: [
                "src/**/*.{ts,tsx}",
                "scripts/**/*.ts",
                "vite-plugins/**/*.ts",
            ],
        },
        "example/wallet-ethcc": {
            // Vite + TanStack Router demo; sources live under app/, the route
            // modules are pulled in through the generated routeTree.
            entry: ["app/routes/**/*.tsx"],
            project: ["app/**/*.{ts,tsx}"],
        },
        "packages/rpc": {
            entry: "**/*.ts",
        },
        "apps/wallet": {
            // Routes are listed explicitly: app/routeTree.gen.ts is gitignored and absent on a fresh checkout.
            entry: [
                "app/*.{ts,tsx}",
                "app/module/**/*.tsx",
                "app/routes/**/*.tsx",
            ],
            ignoreUnresolved: ["./routeTree.gen", "@/routeTree.gen"],
            project: ["app/**/*.{ts,tsx}"],
        },
        "apps/listener": {
            entry: ["app/*.{ts,tsx}", "app/module/**/*.tsx"],
            project: ["app/**/*.{ts,tsx}"],
        },

        "apps/shopify": {
            entry: ["app/routes/**/*.tsx"],
            project: ["app/**/*.{ts,tsx}", "db/**/*.ts"],
            // Loaded by resolved path (createRequire(...).resolve), which knip cannot follow.
            ignoreDependencies: ["pino-pretty"],
        },
        "apps/business": {
            entry: ["src/router.tsx", "src/routes/**/*.tsx"],
            project: ["src/**/*.{ts,tsx}"],
        },
        "services/backend": {
            // scripts/ are the admin CLIs: some repository methods have no other caller.
            entry: ["src/jobs/*.ts", "scripts/*.ts"],
            project: ["src/**/*.ts", "scripts/**/*.ts"],
            includeEntryExports: true,
            // A pino transport target string inside createPinoLogger's options, which knip cannot follow.
            ignoreDependencies: ["pino-pretty"],
        },
        "services/bootstrap": {
            // One-shot migration/backfill runner. src/index.ts is the only
            // process entry -- build.ts bundles exactly that, and `bun run
            // src/index.ts` in the start script already registers it -- so the
            // tuning here is the project glob: it adds the root-level build.ts
            // and drizzle-kit configs alongside src/.
            project: ["*.ts", "src/**/*.ts"],
        },
        "services/credential-sync": {
            // Single-shot sync job, bundled from src/index.ts by build.ts.
            entry: ["src/index.ts"],
            project: ["*.ts", "src/**/*.ts"],
        },
        "packages/app-essentials": {
            // Public API is the `exports` map (".", "./blockchain",
            // "./utils/env", "./utils/platform", "./constants/*"); knip derives
            // those entries from the manifest. Deliberately NOT globbing
            // src/**/index.ts here: src/utils/index.ts and src/webauthn/index.ts
            // are internal barrels and must stay export-checked.
            project: ["src/**/*.ts"],
        },
        "packages/dev-tooling": {
            // Consumed as `../../packages/dev-tooling` (root barrel) by the vite
            // configs, and as `@frak-labs/dev-tooling` via the "." export.
            entry: ["index.ts"],
            project: ["*.ts", "src/**/*.ts"],
        },
        "packages/design-system": {
            // Public API is the `exports` map. The subpath TARGETS are the entry
            // points: "./components/charts" -> src/components/charts/index.ts and
            // "./components/*" -> src/components/*/index.tsx are restated below
            // as a single glob; the remaining targets (./icons, ./breakpoints,
            // ./global, ./theme, ./tokens, ./keyframes, ./sprinkles, ./utils,
            // ./hooks/*, ./styles/inAppBanner) are exact files that knip already
            // registers from the manifest. Everything else under src/ -- the
            // chart internals, src/defaults.css.ts, src/reset-globals.css.ts --
            // is private and stays export-checked.
            entry: ["src/components/*/index.{ts,tsx}"],
            project: ["src/**/*.{ts,tsx}"],
        },
        "packages/test-foundation": {
            // Shared vitest harness. Every `exports` target is a flat file under
            // src/ (vitest.shared, *-setup, wallet-mocks, dom-mocks,
            // tanstack-router-mock) referenced from other workspaces' vitest
            // configs, so the manifest already describes the whole surface.
            project: ["src/**/*.ts"],
        },
        "packages/ui-preview": {
            // `exports` is "." -> src/index.ts only; the entry glob below is
            // wider on purpose so preview roots stay reachable. project also
            // covers src/utils/variables.test.tsx, run by vitest.config.ts.
            entry: ["src/*/index.{ts,tsx}"],
            project: ["src/**/*.{ts,tsx}"],
        },
        "packages/wallet-shared": {
            // 37 export keys: the root "." plus 36 subpaths, FIVE of the
            // subpaths being wildcards. The wildcard targets ("./pairing/*",
            // "./authentication/*", "./wallet/*", "./tokens/*",
            // "./providers/*") make every file under those directories public
            // API -- they are restated as globs here so the whole wildcard-
            // reachable tree is treated as entry rather than dead code. The 32
            // exact targets (src/index.ts, the i18n locales, the stores, the
            // src/common/** hooks and utils, src/types/index.ts, src/test/
            // factories.ts, tests/vitest-fixtures.ts) are registered by knip
            // straight from the manifest.
            entry: [
                "src/pairing/**/*.{ts,tsx}",
                "src/authentication/**/*.{ts,tsx}",
                "src/wallet/**/*.{ts,tsx}",
                "src/tokens/**/*.{ts,tsx}",
                "src/providers/**/*.{ts,tsx}",
            ],
            project: ["src/**/*.{ts,tsx}", "tests/**/*.{ts,tsx}"],
        },
        "sdk/core": {
            entry: ["src/**/index.ts"],
            project: "src/**/*.ts",
        },
        "sdk/react": {
            entry: "src/**/index.{ts,tsx}",
            project: "src/**/*.{ts,tsx}",
        },
        "sdk/components": {
            entry: ["src/components.ts", "src/utils/loader.ts"],
            project: "src/**/*.{ts,tsx}",
        },
    },
    ignoreWorkspaces: [
        // Frozen v0 SDK, kept published for consumers still on the old bundle.
        // Not built or released from this repo any more, so its dead code is
        // expected rather than actionable.
        "sdk/legacy",
        // Gradle projects: their package.json only dispatches to
        // `scripts/run.sh`, so there is no JS/TS graph for knip to analyse.
        "sdk/android",
        "example/native-android",
        // Xcode projects: their package.json only dispatches to
        // `scripts/run.sh`, so there is no JS/TS graph for knip to analyse.
        "sdk/ios",
        "example/native-ios",
    ],
};

export default config;
