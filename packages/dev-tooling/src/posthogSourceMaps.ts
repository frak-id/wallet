import { fileURLToPath } from "node:url";
import posthogRollupPlugin from "@posthog/rollup-plugin";
import type { Plugin } from "vite";
import { POSTHOG_API_HOST, postHogProject } from "./posthog.ts";
import { getSstResource } from "./sandbox.ts";

export type PostHogSourceMapsOptions = {
    stage: string | undefined;
    releaseName: string;
    releaseVersion: string;
};

/**
 * Injects PostHog chunk ids, uploads hidden source maps to the stage's
 * project and deletes them from the output. No plugin at all without
 * `POSTHOG_PERSONAL_API_KEY` or without a stage.
 */
export function postHogSourceMaps({
    stage,
    releaseName,
    releaseVersion,
}: PostHogSourceMapsOptions): Plugin[] {
    const personalApiKey = getSstResource("POSTHOG_PERSONAL_API_KEY");
    if (!personalApiKey) return [];
    const project = postHogProject(stage);
    if (!project) {
        console.warn(
            `[posthog] POSTHOG_PERSONAL_API_KEY is set but ${releaseName} has no stage: source maps are not uploaded.`
        );
        return [];
    }
    const plugin = posthogRollupPlugin({
        personalApiKey,
        projectId: String(project.id),
        host: POSTHOG_API_HOST,
        // The plugin only searches the app's own `node_modules/.bin`, which the isolated linker leaves without the CLI.
        cliBinaryPath: fileURLToPath(
            new URL("../node_modules/.bin/posthog-cli", import.meta.url)
        ),
        sourcemaps: {
            releaseName,
            releaseVersion,
            deleteAfterUpload: true,
        },
    });
    // The plugin is typed against rollup's `PluginContext`, vite 8 runs rolldown's.
    return [{ ...(plugin as Plugin), apply: "build" }];
}
