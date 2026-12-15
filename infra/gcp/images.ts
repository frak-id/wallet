import path from "node:path";
import { normalizedStageName } from "../utils";
import { getRegistryPath } from "./utils";

/**
 * Each image is self-contained: every Dockerfile builds the SDK in its own
 * `sdk-builder` stage. The in-cluster BuildKit keeps its layer cache on a
 * persistent volume and runs an identical stage once for all concurrent builds.
 */

/**
 * Elysia backend.
 */
export const elysiaImage = new dockerbuild.Image("elysia-image", {
    context: { location: $cli.paths.root },
    dockerfile: {
        location: path.join($cli.paths.root, "services/backend/Dockerfile"),
    },
    platforms: ["linux/amd64"],
    buildArgs: {
        NODE_ENV: "production",
        STAGE: normalizedStageName,
    },
    push: true,
    tags: getRegistryPath("backend"),
});

/**
 * Bootstrap (Postgres + libSQL Drizzle migrations + RustFS bucket provisioning).
 */
export const bootstrapImage = new dockerbuild.Image("bootstrap-image", {
    context: { location: $cli.paths.root },
    dockerfile: {
        location: path.join($cli.paths.root, "services/bootstrap/Dockerfile"),
    },
    platforms: ["linux/amd64"],
    buildArgs: {
        NODE_ENV: "production",
        STAGE: normalizedStageName,
    },
    push: true,
    tags: getRegistryPath("bootstrap"),
});

/**
 * Bidirectional MongoDB to sqld credential sync service.
 */
export const credentialSyncImage = new dockerbuild.Image(
    "credential-sync-image",
    {
        context: { location: $cli.paths.root },
        dockerfile: {
            location: path.join(
                $cli.paths.root,
                "services/credential-sync/Dockerfile"
            ),
        },
        platforms: ["linux/amd64"],
        buildArgs: {
            NODE_ENV: "production",
        },
        push: true,
        tags: getRegistryPath("credential-sync"),
    }
);
