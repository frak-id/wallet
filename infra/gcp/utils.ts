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

/** Adds the PostHog key to a BuildKit secrets map only when set: buildx rejects an empty `--secret` value. */
export function withPostHogKey(
    secrets: Record<string, Input<string>>,
    key: Input<string>
): Output<Record<string, string>> {
    return $output({ secrets, key }).apply(({ secrets, key }) =>
        key ? { ...secrets, POSTHOG_PERSONAL_API_KEY: key } : secrets
    );
}
