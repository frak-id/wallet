import * as process from "node:process";
import {
    getSandboxEnv,
    getSstResource,
    postHogDefines,
    postHogProject,
    postHogSourceMaps,
} from "../../packages/dev-tooling/index.ts";
import walletPackage from "./package.json" with { type: "json" };

/**
 * Build-time `define` map, shared by the SPA build (`vite.config.ts`) and the
 * standalone `/sharing` + `/install` build (`vite.standalone.config.ts`).
 *
 * Extracted so the two builds cannot drift: both talk to the same backend,
 * report to the same analytics project and stamp the same app version. A
 * standalone page pointing at a different `BACKEND_URL` than the SPA would be
 * a silent, stage-shaped bug.
 */

const DEBUG = JSON.stringify(false);

const appVersion = process.env.COMMIT_HASH ?? walletPackage.version;

/** CrabNebula rejects dots in a channel name, so `1.1.8` becomes `1-1-8`. */
export function otaChannelFor(
    stage: string,
    platform: "ios" | "android",
    version: string
) {
    return `${stage}-${platform}-${version.replaceAll(".", "-")}`;
}

export type PlatformFlags = {
    isTauri: boolean;
    isTauriIos: boolean;
    isTauriAndroid: boolean;
};

/** A prod app never ships without analytics; a missing upload key only costs source maps. */
function assertProdAnalytics() {
    if (process.env.FRAK_VARIANT !== "prod") return;
    if (!postHogProject(getSstResource("STAGE"))) {
        throw new Error(
            "[wallet build] FRAK_VARIANT=prod but no stage resolved a PostHog project: a prod app must never ship without analytics."
        );
    }
    if (!getSstResource("POSTHOG_PERSONAL_API_KEY")) {
        console.warn(
            "[wallet build] FRAK_VARIANT=prod without POSTHOG_PERSONAL_API_KEY: source maps are not uploaded."
        );
    }
}

export async function getDefineProps({
    isTauri,
    isTauriIos,
    isTauriAndroid,
}: PlatformFlags) {
    const sandboxEnv = await getSandboxEnv();
    const backendUrl =
        sandboxEnv.backendUrl ??
        getSstResource("BACKEND_URL") ??
        "https://backend.gcp-dev.frak.id";

    // Fail loud instead of silently shipping the dev backend in a prod app.
    // `sst shell` serves `BACKEND_URL` from the last *deployed* stage state, not
    // from current code — so a stale/undeployed `prod` stage makes the resource
    // resolve to `undefined` here and fall back to the dev default. The mobile
    // release sets `FRAK_VARIANT=prod` directly (independent of SST), so use it
    // as the authoritative prod-build signal: if we're building the prod app but
    // the backend still points at a dev host, that's a broken release — abort.
    if (
        process.env.FRAK_VARIANT === "prod" &&
        (backendUrl.includes("gcp-dev") || backendUrl.includes("-dev."))
    ) {
        throw new Error(
            `[wallet build] FRAK_VARIANT=prod but BACKEND_URL resolved to "${backendUrl}". ` +
                `The prod stage's SST_RESOURCE_BACKEND_URL is missing — run \`sst deploy --stage prod\` ` +
                `to sync the BACKEND_URL linkable into the deployed state before building.`
        );
    }

    assertProdAnalytics();

    const stage = getSstResource("STAGE") ?? "dev";
    const isProd = process.env.STAGE?.includes("prod") ?? false;

    // OTA channel for this exact binary: stage (BACKEND_URL), platform (__IS_IOS__)
    // and version (the Rust command surface) are all baked in. `walletPackage.version`,
    // not `appVersion`, which is COMMIT_HASH on web deploys. Must match the channel
    // computed in wallet-ota-hotfix.yml. `null` disables OTA.
    const otaPlatform = isTauriIos ? "ios" : isTauriAndroid ? "android" : null;
    const otaChannel = otaPlatform
        ? otaChannelFor(stage, otaPlatform, walletPackage.version)
        : null;

    return {
        "process.env.STAGE": JSON.stringify(stage),
        "process.env.BACKEND_URL": JSON.stringify(backendUrl),
        "process.env.ERPC_URL": JSON.stringify(
            getSstResource("ERPC_URL") ??
                "https://erpc.gcp-dev.frak.id/nexus-rpc/evm/"
        ),
        "process.env.DRPC_API_KEY": JSON.stringify(
            getSstResource("DRPC_API_KEY")
        ),
        "process.env.PIMLICO_API_KEY": JSON.stringify(
            getSstResource("PIMLICO_API_KEY")
        ),
        "process.env.NEXUS_RPC_SECRET": JSON.stringify(
            getSstResource("NEXUS_RPC_SECRET")
        ),
        "process.env.VAPID_PUBLIC_KEY": JSON.stringify(
            getSstResource("VAPID_PUBLIC_KEY")
        ),
        "process.env.DEBUG": JSON.stringify(DEBUG),
        // Build-time platform constants consumed by
        // `packages/app-essentials/src/utils/platform.ts`. Substituted to literal
        // booleans so Rolldown's `inlineConst` propagates them to every call site
        // and dead-code-eliminates the unreachable branches (and their `@tauri-apps/*`
        // dynamic imports).
        __IS_TAURI__: JSON.stringify(isTauri),
        __IS_IOS__: JSON.stringify(isTauriIos),
        __IS_ANDROID__: JSON.stringify(isTauriAndroid),
        __OTA_CHANNEL__: JSON.stringify(otaChannel),
        "process.env.APP_VERSION": JSON.stringify(appVersion),
        // Set only by wallet-ota-hotfix.yml: the commit an OTA bundle was built from.
        "process.env.OTA_UPDATE_ID": JSON.stringify(process.env.OTA_UPDATE_ID),
        "process.env.FRAK_WALLET_URL": JSON.stringify(
            sandboxEnv.walletUrl ??
                getSstResource("FRAK_WALLET_URL") ??
                "https://wallet-dev.frak.id"
        ),
        ...postHogDefines(getSstResource("STAGE")),
        "process.env.WEBAUTHN_RP_ID": JSON.stringify(
            process.env.WEBAUTHN_RP_ID
        ),
        // Same split as the listener: prod opens id.frak.wallet, every other stage the dev variant.
        "process.env.DEEP_LINK_SCHEME": JSON.stringify(
            isProd ? "frakwallet://" : "frakwallet-dev://"
        ),
        "process.env.ANDROID_SHA256_FINGERPRINT": JSON.stringify(
            getSstResource("ANDROID_SHA256_FINGERPRINT")
        ),
    };
}

/** Source-map upload shared by both builds, released as `APP_VERSION`. */
export function walletSourceMaps() {
    return postHogSourceMaps({
        stage: getSstResource("STAGE"),
        releaseName: "frak-wallet",
        releaseVersion: appVersion,
    });
}

export type WalletDefines = Awaited<ReturnType<typeof getDefineProps>>;

/**
 * Read a resolved value back out of the define map rather than resolving it a
 * second time, so a `<link rel=preconnect>` can never point somewhere the app
 * does not. `JSON.stringify` yields the value `undefined` for an unset
 * resource, not a JSON string, hence the type guard.
 */
export function readDefine(
    define: WalletDefines,
    key: keyof WalletDefines
): string | undefined {
    const raw = define[key];
    return typeof raw === "string" ? JSON.parse(raw) : undefined;
}
