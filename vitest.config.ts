import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        // With `--changed`, an edit to one of these reruns everything: the
        // lockfile and path aliases change what a file resolves to without
        // touching any import edge. Vitest's defaults (package.json, vite and
        // vitest configs) are repeated because setting this replaces them.
        forceRerunTriggers: [
            "**/package.json/**",
            "**/{vitest,vite}.config.*/**",
            "**/bun.lock",
            "**/tsconfig*.json",
        ],
        // One project per `vitest.config.ts`, discovered by glob.
        projects: [
            "apps/*/vitest.config.ts",
            "packages/*/vitest.config.ts",
            "sdk/*/vitest.config.ts",
            "services/*/vitest.config.ts",
            // Outside the workspace, so it needs its own entry.
            "scripts/vitest.config.ts",
        ],
    },
});
