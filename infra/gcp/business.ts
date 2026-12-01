import path from "node:path";
import type { Resource } from "@pulumi/pulumi";
import { KubernetesService } from "../components/KubernetesService";
import {
    backendUrl,
    drpcApiKey,
    erpcUrl,
    nexusRpcSecret,
    onRampUrl,
    postHogPersonalApiKey,
    walletUrl,
} from "../config";
import { normalizedStageName } from "../utils";
import { gatewayRoute } from "./gateway";
import {
    cachedImage,
    getRegistryPath,
    walletNamespace,
    withPostHogKey,
} from "./utils";

export const businessEnv = {
    STAGE: normalizedStageName,
    FRAK_WALLET_URL: walletUrl,
    BACKEND_URL: backendUrl,
    ERPC_URL: erpcUrl,
    DRPC_API_KEY: drpcApiKey.value,
    NEXUS_RPC_SECRET: nexusRpcSecret.value,
    FUNDING_ON_RAMP_URL: onRampUrl.value,
    POSTHOG_PERSONAL_API_KEY: postHogPersonalApiKey.value,
};

let businessImage = $output("");
const dependency: Resource[] = [];

if (!$dev) {
    // Build the business SPA image
    const image = cachedImage("business", {
        context: {
            location: $cli.paths.root,
        },
        dockerfile: {
            location: path.join($cli.paths.root, "apps/business/Dockerfile"),
        },
        // Non-secret build args
        buildArgs: {
            NODE_ENV: "production",
            STAGE: businessEnv.STAGE,
            FRAK_WALLET_URL: businessEnv.FRAK_WALLET_URL,
            BACKEND_URL: businessEnv.BACKEND_URL,
            ERPC_URL: businessEnv.ERPC_URL,
            // Query-persister cache buster; empty locally disables busting.
            COMMIT_HASH: process.env.COMMIT_HASH ?? "",
        },
        // Secrets passed via BuildKit (not stored in layers)
        secrets: withPostHogKey(
            {
                DRPC_API_KEY: businessEnv.DRPC_API_KEY,
                NEXUS_RPC_SECRET: businessEnv.NEXUS_RPC_SECRET,
                FUNDING_ON_RAMP_URL: businessEnv.FUNDING_ON_RAMP_URL,
            },
            businessEnv.POSTHOG_PERSONAL_API_KEY
        ),
        platforms: ["linux/amd64"],
        push: true,
        tags: getRegistryPath("business"),
    });

    dependency.push(image);

    businessImage = image.ref;
}

export const businessService = new KubernetesService(
    "business",
    {
        namespace: walletNamespace.metadata.name,
        appLabels: {
            app: "business-frontend",
        },

        // Dev command (runs when `sst dev` is active)
        dev: {
            dev: {
                command: "bun run dev",
                directory: "apps/business",
                autostart: true,
            },
            environment: businessEnv,
        },

        // Pod config
        pod: {
            containers: [
                {
                    name: "business",
                    image: businessImage,
                    ports: [{ containerPort: 80 }],
                    resources: {
                        limits: { cpu: "50m", memory: "256Mi" },
                        requests: { cpu: "20m", memory: "64Mi" },
                    },
                    // No runtime env needed — all config is baked into JS at build time via Vite define
                },
            ],
        },

        // Service config
        service: {
            ports: [
                { port: 80, targetPort: 80, protocol: "TCP", name: "http" },
            ],
        },

        httpRoute: gatewayRoute("business", "business"),
    },
    {
        dependsOn: dependency,
    }
);
