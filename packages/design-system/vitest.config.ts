import sharedConfig, {
    getReactOnlyPlugins,
} from "@frak-labs/test-foundation/vitest.shared";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";

// Storybook's own runner sets VITEST_STORYBOOK and looks for `storybookTest` in
// this file, so the story tests stay out of the root workspace's unit run.
const storyTests = process.env.VITEST_STORYBOOK === "true";

// `storybookTest` merges `.storybook/main.ts` `viteFinal` (plugins, CSS, optimizeDeps).
const storybookConfig = defineConfig({
    plugins: [
        storybookTest({
            configDir: `${import.meta.dirname}/.storybook`,
            storybookScript: "bun run storybook",
        }),
    ],
    test: {
        browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
        },
    },
});

const unitConfig = mergeConfig(
    sharedConfig,
    defineConfig({
        plugins: [...(await getReactOnlyPlugins()), vanillaExtractPlugin()],
        test: {
            name: "design-system-unit",
            setupFiles: [
                "@frak-labs/test-foundation/react-testing-library-setup",
                "@frak-labs/test-foundation/shared-setup",
            ],
            include: ["src/**/*.{test,spec}.{ts,tsx}"],
        },
    })
);

export default storyTests ? storybookConfig : unitConfig;
