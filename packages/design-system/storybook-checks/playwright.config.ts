import process from "node:process";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.COMPONENT_CHECKS_PORT ?? 3300);
// The server binds `COMPONENT_CHECKS_HOST` (CI widens it: loopback is unreachable across
// a container's network namespace); Playwright always connects to loopback.
const HOST = process.env.COMPONENT_CHECKS_HOST ?? "127.0.0.1";
const BASE_URL = `http://127.0.0.1:${PORT}`;

// CI builds Storybook beside the browser download and sets this so the build is not repeated.
const PREBUILT = process.env.COMPONENT_CHECKS_PREBUILT === "1";

const ENGINES = {
    chromium: devices["Desktop Chrome"],
    webkit: devices["Desktop Safari"],
    firefox: devices["Desktop Firefox"],
};
const isEngine = (name: string): name is keyof typeof ENGINES =>
    Object.hasOwn(ENGINES, name);
// A typo must fail the run, not quietly drop an engine.
const browsers = (process.env.COMPONENT_CHECKS_BROWSERS ?? "chromium")
    .split(",")
    .map((name) => name.trim())
    .map((name) => {
        if (!isEngine(name))
            throw new Error(
                `COMPONENT_CHECKS_BROWSERS: unknown engine "${name}" (use ${Object.keys(ENGINES).join(", ")})`
            );
        return name;
    });

export default defineConfig({
    testDir: ".",
    testMatch: "**/*.check.ts",
    outputDir: "./test-results",
    snapshotDir: "./snapshots",

    // Baselines are machine-specific (platform suffix) and gitignored, so a checkout
    // without them would fail every pixel assertion: opt in once one exists.
    ignoreSnapshots: !process.env.COMPONENT_CHECKS_SNAPSHOTS,

    projects: browsers.map((name) => ({ name, use: { ...ENGINES[name] } })),

    // Playwright starts this before it loads the spec, which lists the stories from the built `index.json`.
    webServer: {
        cwd: "..",
        command: `${PREBUILT ? "" : "storybook build && "}vite preview --outDir storybook-static --host ${HOST} --port ${PORT} --strictPort`,
        url: `${BASE_URL}/index.json`,
        // A server left on the port by another worktree would be tested in place of this build.
        reuseExistingServer: false,
        timeout: 120_000,
        stdout: "pipe",
        stderr: "pipe",
    },

    use: {
        baseURL: BASE_URL,
        // Dates and number formats render differently per machine otherwise.
        locale: "en-US",
        timezoneId: "UTC",
        screenshot: "only-on-failure",
        video: "off",
        trace: "off",
        actionTimeout: 8_000,
        navigationTimeout: 15_000,
    },

    fullyParallel: true,
    retries: 0,
    reporter: [["list"], ["html", { open: "never", outputFolder: "./report" }]],
    forbidOnly: !!process.env.CI,
});
