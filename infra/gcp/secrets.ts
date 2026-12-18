import {
    POSTHOG_API_HOST,
    POSTHOG_INGEST_HOST,
    postHogProject,
} from "../../packages/dev-tooling/src/posthog.ts";
import {
    androidSha256Fingerprint,
    businessUrl,
    drpcApiKey,
    erpcUrl,
    fcmServiceAccount,
    jwtBusinessSecret,
    moneriumClientId,
    mongoNexusUri,
    nexusRpcSecret,
    pimlicoApiKey,
    platformAdminWallets,
    postHogPersonalApiKey,
    productSetupCodeSalt,
    resendApiKey,
    rustfsCdnBaseUrl,
    rustfsEndpoint,
    shopifyApiSecret,
    shopifyClientId,
    sqldUrl,
    takeadsApiKey,
    vapidPublicKey,
    walletUrl,
} from "../config";
import { isProd, normalizedStageName } from "../utils";

const dbStage = normalizedStageName === "production" ? "production" : "staging";

// Get Some db parameters
export const dbInstance = $output(
    gcp.sql.getDatabaseInstance({
        name: `master-db-${dbStage}`,
    })
);
const dbPassword = $output(
    gcp.secretmanager.getSecretVersion({
        secret: `wallet-backend-db-secret-${dbStage}`,
    })
).apply((secret) => secret.secretData);

// Dedicated Shopify DB password on the same master instance. Isolated role +
// secret from the backend's wallet-backend credentials (provisioned out-of-band
// by the DB team, same flow as wallet-backend-db-secret).
const shopifyDbPassword = $output(
    gcp.secretmanager.getSecretVersion({
        secret: `shopify-db-secret-${dbStage}`,
    })
).apply((secret) => secret.secretData);

const masterPkey = $output(
    gcp.secretmanager.getSecretVersion({
        secret: `master-pkey-${isProd ? "prod" : "dev"}`,
    })
).apply((secret) => secret.secretData);

// RustFS credentials (shared prod pod, stored in GCP Secret Manager by infra-core)
const rustfsAccessKey = $output(
    gcp.secretmanager.getSecretVersion({
        secret: "rustfs-access-key-production",
    })
).apply((secret) => secret.secretData);
const rustfsSecretKey = $output(
    gcp.secretmanager.getSecretVersion({
        secret: "rustfs-secret-key-production",
    })
).apply((secret) => secret.secretData);

// Shopify dedicated Postgres credentials (isolated role, shared master instance).
export const shopifyPostgresEnv = {
    POSTGRES_DB: "shopify",
    POSTGRES_USER: `shopify_${dbStage}`,
    POSTGRES_PASSWORD: shopifyDbPassword,
    POSTGRES_HOST: dbInstance.privateIpAddress,
};

export const postgresEnv = {
    POSTGRES_DB: "wallet-backend",
    POSTGRES_USER: `wallet-backend_${dbStage}`,
    POSTGRES_PASSWORD: dbPassword,
    POSTGRES_HOST: dbInstance.privateIpAddress,
    POSTGRES_SCHEMA: "public",
};

/**
 * Env subset consumed by the bootstrap Job (Postgres + libSQL migrations + RustFS bucket provisioning).
 */
export const bootstrapEnv = {
    STAGE: normalizedStageName,
    ...postgresEnv,
    LIBSQL_URL: sqldUrl,
    RUSTFS_ENDPOINT: rustfsEndpoint,
    RUSTFS_ACCESS_KEY: rustfsAccessKey,
    RUSTFS_SECRET_KEY: rustfsSecretKey,
};

export const elysiaEnv = {
    // Global
    STAGE: normalizedStageName,
    ERPC_URL: erpcUrl,
    FRAK_WALLET_URL: walletUrl,
    BUSINESS_URL: businessUrl,
    MASTER_KEY_SECRET: masterPkey,
    // Postgres related
    ...postgresEnv,

    // Sqld database
    LIBSQL_URL: sqldUrl,

    // Mongo related
    MONGODB_NEXUS_URI: mongoNexusUri.value,

    // Sessions
    JWT_SECRET: new sst.Secret("JWT_SECRET").value,
    JWT_SDK_SECRET: new sst.Secret("JWT_SDK_SECRET").value,
    JWT_BUSINESS_SECRET: jwtBusinessSecret.value,
    PLATFORM_ADMIN_WALLETS: platformAdminWallets.value,
    PRODUCT_SETUP_CODE_SALT: productSetupCodeSalt.value,
    // Flip to "true" to reject login challenges that carry no `frak-login:`
    // prefix, once `login_challenge_total{verdict="legacy"}` reaches zero.
    WALLET_REQUIRE_FRESH_LOGIN_CHALLENGE: "false",

    // Notifications
    VAPID_PUBLIC_KEY: vapidPublicKey.value,
    VAPID_PRIVATE_KEY: new sst.Secret("VAPID_PRIVATE_KEY").value,

    // API key's
    PIMLICO_API_KEY: pimlicoApiKey.value,
    DRPC_API_KEY: drpcApiKey.value,
    COIN_GECKO_API_KEY: new sst.Secret("COIN_GECKO_API_KEY").value,
    NEXUS_RPC_SECRET: nexusRpcSecret.value,
    AIRTABLE_API_KEY: new sst.Secret("AIRTABLE_API_KEY").value,
    SLACK_BOT_TOKEN: new sst.Secret("SLACK_BOT_TOKEN").value,
    // Merchant top-up notifications; the bot must be a member of the channel.
    SLACK_PAYMENTS_CHANNEL: "payments",
    // Production only, empty = off; the bot must be a member of the channel.
    SLACK_MERCHANT_ALERTS_CHANNEL: isProd ? "merchant-alerts" : "",
    // Signing secret of the Stripe endpoint `/ext/payments/stripe/webhook`; empty = off.
    STRIPE_WEBHOOK_SECRET: new sst.Secret("STRIPE_WEBHOOK_SECRET", "").value,

    // Resend (transactional email)
    RESEND_API_KEY: resendApiKey.value,
    RESEND_FROM_EMAIL: "noreply@frak-labs.com",

    // TakeAds affiliate integration
    TAKEADS_API_KEY: takeadsApiKey.value,

    // Shopify related
    SHOPIFY_API_SECRET: shopifyApiSecret.value,
    SHOPIFY_CLIENT_ID: shopifyClientId.value,

    // Monerium (EUR e-money): OAuth tokens stay server-side
    MONERIUM_CLIENT_ID: moneriumClientId.value,
    // Must equal the app name registered at Monerium for MONERIUM_CLIENT_ID.
    MONERIUM_APP_NAME: isProd ? "Frak" : "Frak Legacy",

    // Instagram certification for the Frak Game (Meta app per stage); any empty = off.
    INSTAGRAM_APP_SECRET: new sst.Secret("INSTAGRAM_APP_SECRET", "").value,
    INSTAGRAM_WEBHOOK_VERIFY_TOKEN: new sst.Secret(
        "INSTAGRAM_WEBHOOK_VERIFY_TOKEN",
        ""
    ).value,
    // Seed only: the backend stores and renews the token itself afterwards.
    INSTAGRAM_ACCESS_TOKEN: new sst.Secret("INSTAGRAM_ACCESS_TOKEN", "").value,

    // Mobile
    ANDROID_SHA256_FINGERPRINT: androidSha256Fingerprint.value,

    // FCM
    FCM_SERVICE_ACCOUNT_JSON: fcmServiceAccount.value,

    // RustFS (object storage for media uploads)
    RUSTFS_ENDPOINT: rustfsEndpoint,
    RUSTFS_ACCESS_KEY: rustfsAccessKey,
    RUSTFS_SECRET_KEY: rustfsSecretKey,
    RUSTFS_CDN_BASE_URL: rustfsCdnBaseUrl,

    // PostHog (EU cloud): capture goes through the managed proxy, Endpoints through the API host.
    POSTHOG_HOST: POSTHOG_INGEST_HOST,
    POSTHOG_TOKEN: postHogProject($app.stage)?.token ?? "",
    POSTHOG_API_HOST: POSTHOG_API_HOST,
    POSTHOG_PROJECT_ID: String(postHogProject($app.stage)?.id ?? ""),
    POSTHOG_PERSONAL_API_KEY: postHogPersonalApiKey.value,

    // Mobile app version floor (hard-update gate). `0.0.0` = disabled.
    // Bump when shipping a breaking change that requires a forced upgrade.
    // `|| default`, never `??`: an unset `${{ vars.X }}` arrives as the empty
    // string, which `??` would forward verbatim.
    MIN_VERSION_IOS: process.env.MIN_VERSION_IOS?.trim() || "0.0.0",
    MIN_VERSION_ANDROID: process.env.MIN_VERSION_ANDROID?.trim() || "0.0.0",
};
