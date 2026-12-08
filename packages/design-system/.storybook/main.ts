import { defineMain } from "@storybook/react-vite/node";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import react from "@vitejs/plugin-react";
import { mergeConfig } from "vite";
import { lightningCssConfig } from "../../dev-tooling/index.ts";

export default defineMain({
    framework: "@storybook/react-vite",
    stories: ["../src/**/*.stories.@(ts|tsx)"],
    addons: [
        "@storybook/addon-docs",
        "@storybook/addon-a11y",
        "@storybook/addon-vitest",
    ],
    core: {
        disableTelemetry: true,
        disableWhatsNewNotifications: true,
    },
    typescript: {
        // Server-side docgen reads `typescript` from this package: TS 6, not the TS 7 `tsc`.
        docgenSpecifier: "typescript",
    },
    viteFinal: (config) =>
        mergeConfig(config, {
            css: lightningCssConfig,
            plugins: [react(), vanillaExtractPlugin()],
            // Discovered on first use, they make Vite re-optimise mid-load: "Failed to fetch dynamically imported module".
            // `storybookTest` merges this whole config, so it covers the story tests too.
            optimizeDeps: {
                include: [
                    "react-dom/client",
                    "react/jsx-dev-runtime",
                    "@vanilla-extract/sprinkles/createRuntimeSprinkles",
                    "@vanilla-extract/recipes/createRuntimeFn",
                ],
            },
        }),
});
