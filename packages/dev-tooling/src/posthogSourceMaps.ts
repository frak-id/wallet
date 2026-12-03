import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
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
    const vitePlugin = plugin as Plugin;
    return [
        {
            ...vitePlugin,
            apply: "build",
            writeBundle: keepBuildingOnFailure(vitePlugin.writeBundle),
        },
    ];
}

/** A failed upload must never block a deploy: warn, and drop the hidden maps it would have deleted. */
function keepBuildingOnFailure(
    hook: Plugin["writeBundle"]
): Plugin["writeBundle"] {
    const upload = typeof hook === "function" ? hook : hook?.handler;
    if (!upload) return hook;
    return {
        sequential: true,
        async handler(options, bundle) {
            try {
                await upload.call(this, options, bundle);
            } catch (error) {
                console.warn(
                    "[posthog] source map upload failed, the build goes on without it:",
                    error
                );
                const dir =
                    options.dir ?? (options.file && dirname(options.file));
                if (!dir) return;
                await Promise.allSettled(
                    Object.entries(bundle)
                        .filter(([, output]) => output.type === "chunk")
                        .map(([fileName]) =>
                            rm(resolve(dir, `${fileName}.map`), { force: true })
                        )
                );
            }
        },
    };
}
