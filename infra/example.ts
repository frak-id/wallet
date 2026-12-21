import { walletUrl } from "./config";
import { normalizedStageName } from "./utils";

/**
 * EthCC wallet demo website
 */
export const ethccWebsite = new sst.aws.StaticSite("WalletExampleEthCC", {
    path: "example/wallet-ethcc",
    // Set the custom domain
    domain: {
        name: "ethcc.frak-labs.com",
    },
    build: {
        command: "bun run build",
        output: "dist",
    },
    vite: {
        types: "./sst-env.d.ts",
    },
    // Environment variables
    environment: {
        STAGE: normalizedStageName,
        FRAK_WALLET_URL: walletUrl,
    },
    dev: { autostart: false },
});

/**
 * Offline PWA demo (installable, fully mocked, no Frak backend).
 * Unhashed files stay revalidated so a deploy reaches installed copies.
 */
function offlineDemoSite(name: string, path: string, domain: string) {
    return new sst.aws.StaticSite(name, {
        path,
        domain: { name: domain },
        build: {
            command: "bun run build",
            output: "dist",
        },
        assets: {
            fileOptions: [
                {
                    files: "**",
                    cacheControl: "max-age=31536000,public,immutable",
                },
                {
                    files: [
                        "**/*.html",
                        "sw.js",
                        "manifest.webmanifest",
                        "fonts/*",
                        "icons/*",
                    ],
                    cacheControl: "max-age=0,no-cache,no-store,must-revalidate",
                },
            ],
        },
        dev: { autostart: false },
    });
}

export const referralDemoWebsite = offlineDemoSite(
    "ReferralDemo",
    "example/referral-demo",
    "referral-demo.frak-labs.com"
);

/** Book referral on a mocked lisez.com. */
export const lisezDemoWebsite = offlineDemoSite(
    "LisezDemo",
    "example/lisez-demo",
    "lisez-demo.frak-labs.com"
);

/**
 * Vanilla JS demo website
 */
export const vanillaJsWebsite = new sst.aws.StaticSite("VanillaJsDemo", {
    path: "example/vanilla-js",
    // Set the custom domain
    domain: {
        name: "vanilla.frak-labs.com",
    },
    build: {
        command: "bun run build",
        output: "dist",
    },
    vite: {
        types: "./sst-env.d.ts",
    },
    environment: {
        STAGE: normalizedStageName,
        FRAK_WALLET_URL: walletUrl,
    },
    dev: { autostart: false },
});
