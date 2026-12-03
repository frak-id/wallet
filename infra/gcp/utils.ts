import type { Input, Output } from "@pulumi/pulumi";
import { isProd, normalizedStageName } from "../utils";

export const baseDomainName = isProd ? "gcp.frak.id" : "gcp-dev.frak.id";

// Local port the GCP DB tunnel (infra/gcp/dev.ts `db-tunnel`) forwards to the
// shared master Postgres. Shared so dev DB consumers (backend, shopify) agree.
export const dbTunnelLocalPort = "8888";

// Create a dedicated namespace for the wallet
export const walletNamespace = new kubernetes.core.v1.Namespace(
    "infra-wallet",
    {
        metadata: { name: `wallet-${normalizedStageName}` },
    }
);

const imageRetentionPeriod = isProd ? "30d" : "7d";
const registryLocation = "europe-west1";
const registryId = `wallet-${normalizedStageName}`;

let registryPath: Output<string> | undefined;
if (!$dev) {
    const registry = new gcp.artifactregistry.Repository("wallet-gcr", {
        repositoryId: registryId,
        format: "DOCKER",
        description: "Artifact registry for the wallet images",
        location: registryLocation,
        project: gcp.config.project,
        cleanupPolicyDryRun: false,
        cleanupPolicies: [
            {
                id: "keep-recent-versions",
                action: "KEEP",
                mostRecentVersions: {
                    keepCount: 5,
                },
            },
            {
                id: "delete-old-commit-tags",
                action: "DELETE",
                condition: {
                    tagState: "TAGGED",
                    tagPrefixes: ["git-", "local-"],
                    olderThan: imageRetentionPeriod,
                },
            },
            {
                id: "delete-untagged",
                action: "DELETE",
                condition: {
                    tagState: "UNTAGGED",
                    olderThan: "1d",
                },
            },
        ],
    });
    registryPath = registry.location.apply(
        (location) =>
            `${location}-docker.pkg.dev/${gcp.config.project}/${registryId}`
    );
}

export function getRegistryPath(image: string) {
    if ($dev) {
        return [`wallet-${image}`];
    }
    return (
        registryPath?.apply((path) => [
            `${path}/${image}:${process.env.COMMIT_HASH ? `git-${process.env.COMMIT_HASH}` : "local-build"}`,
            `${path}/${image}:latest`,
        ]) ?? []
    );
}

/**
 * Adds `PREVIOUS_IMAGE` to the build args: the digest-pinned URI of the image's current
 * `:latest`, so the Dockerfile can carry the previous release's assets. A bare tag could be
 * served from BuildKit's cache. Left out when nothing was pushed yet (the Dockerfile default applies).
 */
export function withPreviousImage(
    image: string,
    buildArgs: Record<string, Input<string>>
): Output<Record<string, string>> {
    const previous = $dev
        ? undefined
        : gcp.artifactregistry
              .getDockerImage({
                  location: registryLocation,
                  repositoryId: registryId,
                  imageName: `${image}:latest`,
                  project: gcp.config.project,
              })
              .then(
                  (found) => found.selfLink,
                  (error) => {
                      $util.log.warn(
                          `No ${image}:latest to carry assets from: ${error}`
                      );
                      return undefined;
                  }
              );
    return $output({ args: buildArgs, previous }).apply(({ args, previous }) =>
        previous ? { ...args, PREVIOUS_IMAGE: previous } : args
    );
}

/**
 * In-cluster zot registry, reachable in plain HTTP. The buildkit daemon already
 * trusts this hostname via its buildkitd.toml (registry."..." with http = true),
 * so no insecure flag is required at the build-invocation level.
 */
const ZOT_HOST = "zot.zot.svc.cluster.local:5000";

/**
 * Sanitize the current git ref into a valid OCI tag (alnum, dot, dash, underscore,
 * lowercase, length-capped). Falls back to `dev` when unset so local SST runs still
 * resolve to a sensible cache namespace.
 */
const sanitizedBranch = (process.env.GITHUB_REF_NAME ?? "dev")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .toLowerCase()
    .slice(0, 100);

// `cacheFrom`/`cacheTo` are owned here: this wrapper exists to set them. They are
// `Input<Input<T>[]>` upstream, so a caller-supplied value could be an Output and
// would not be spreadable into the arrays below.
type CachedImageArgs = Omit<dockerbuild.ImageArgs, "cacheFrom" | "cacheTo"> & {
    /**
     * Override the zot cache repository. Defaults to `cache/<image-name>` which
     * gives each image its own namespace (no write contention between parallel
     * builds, while blob-level dedup in zot still recovers shared layer storage).
     */
    cacheRepo?: string;
};

/**
 * Wrap `dockerbuild.Image` with import/export cache pointing at the in-cluster zot.
 *
 * Cache key strategy:
 *   - Per-image repo (`cache/<name>`) avoids manifest write contention between
 *     concurrent builds and keeps retention policies trivially scoped.
 *   - `cacheTo` writes to the current branch tag — long-lived branches accumulate
 *     their own warm cache.
 *   - `cacheFrom` falls back to `branch-dev` then `branch-main` so cold PR builds
 *     pick up the freshest available baseline.
 *
 * `mode: "max"` exports every intermediate layer (not just the final image) which
 * is what lets multi-stage Dockerfiles actually benefit from registry cache.
 * `imageManifest` + `ociMediaTypes` produce OCI-native manifests, matching zot's
 * preferred flavor and avoiding the occasional Docker-schema cache-miss footgun.
 */
export function cachedImage(
    name: string,
    args: CachedImageArgs
): dockerbuild.Image {
    const repo = args.cacheRepo ?? `cache/${name}`;
    const cacheRef = (tag: string) => `${ZOT_HOST}/${repo}:${tag}`;

    return new dockerbuild.Image(name, {
        ...args,
        cacheFrom: [
            { registry: { ref: cacheRef(`branch-${sanitizedBranch}`) } },
            { registry: { ref: cacheRef("branch-dev") } },
            { registry: { ref: cacheRef("branch-main") } },
        ],
        cacheTo: [
            {
                registry: {
                    ref: cacheRef(`branch-${sanitizedBranch}`),
                    mode: "max",
                    imageManifest: true,
                    ociMediaTypes: true,
                },
            },
        ],
    });
}

/** Adds the PostHog key to a BuildKit secrets map only when set: buildx rejects an empty `--secret` value. */
export function withPostHogKey(
    secrets: Record<string, Input<string>>,
    key: Input<string>
): Output<Record<string, string>> {
    return $output({ secrets, key }).apply(({ secrets, key }) =>
        key ? { ...secrets, POSTHOG_PERSONAL_API_KEY: key } : secrets
    );
}
