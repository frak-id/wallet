import { fetchRewardsEntry } from "../actions/getMerchantRewards";
import { createIFrameFrakClient } from "../clients";
import { setEnvironment } from "../config/environment";
import { loadCachedConfig } from "../config/loadCachedConfig";
import { sdkConfigStore } from "../config/sdkConfigStore";
import type { FrakClient, FrakWalletSdkConfig, Language } from "../types";
import { createIframe, getSupportedCurrency } from "../utils";
import { isUuid } from "../utils/uuid";

/**
 * Directly setup the Frak client with an iframe
 * Return when the FrakClient is ready (setup and communication estbalished with the wallet)
 *
 * @param config - The configuration to use for the Frak Wallet SDK
 * @returns a Promise with the Frak Client, or `undefined` if the wallet iframe has not connected after the 30 s handshake deadline (the client is then detached and the hidden iframe stays on the page)
 *
 * @example
 * const frakConfig: FrakWalletSdkConfig = {
 *     metadata: {
 *         name: "My app title",
 *     },
 * }
 * const client = await setupClient({ config: frakConfig });
 */
export async function setupClient({
    config,
}: {
    config: FrakWalletSdkConfig;
}): Promise<FrakClient | undefined> {
    const preparedConfig = prepareConfig(config);

    // Before scoping: a scoped store tells the reward components the backend URL is final.
    setEnvironment(preparedConfig.env);

    // Return visits paint the merchant's cached settings now, not after the iframe loads.
    const lang = loadCachedConfig(preparedConfig);

    // Warms `resolve`'s cache before the iframe loads.
    if (!sdkConfigStore.isCacheFresh) {
        void sdkConfigStore.resolve(preparedConfig.domain, lang);
    }
    prefetchRewards(
        preparedConfig.domain,
        lang,
        preparedConfig.metadata.merchantId
    );

    const iframe = await createIframe({
        config: preparedConfig,
    });

    if (!iframe) {
        console.error("Failed to create iframe");
        return;
    }

    const client = await createIFrameFrakClient({
        config: preparedConfig,
        iframe,
    });

    if (!(await client.waitForConnection)) {
        console.error("Failed to connect to client");
        await client.destroy({ detachOnly: true });
        return;
    }

    await client.waitForSetup;

    return client;
}

/**
 * Start the rewards request now, so the reward components find it done or in flight. Best effort.
 * The page's own id is only a head start: components read the rewards of the id `resolve` returns.
 */
function prefetchRewards(
    domain?: string,
    lang?: Language,
    pageMerchantId?: string
): void {
    const known =
        sdkConfigStore.getMerchantId() ??
        (isUuid(pageMerchantId) ? pageMerchantId : undefined);
    const merchantId = known
        ? Promise.resolve(known)
        : sdkConfigStore.resolve(domain, lang).then((c) => c?.merchantId);
    merchantId
        .then((id) => (id ? fetchRewardsEntry(id) : undefined))
        .catch(() => {});
}

/** Normalise the config currency to one the wallet supports. */
function prepareConfig(config: FrakWalletSdkConfig): FrakWalletSdkConfig {
    const supportedCurrency = getSupportedCurrency(config.metadata.currency);

    return {
        ...config,
        metadata: {
            ...config.metadata,
            currency: supportedCurrency,
        },
    };
}
