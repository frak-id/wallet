import { FrakRpcError, RpcErrorCodes } from "@frak-labs/frame-connector";
import { sdkConfigStore } from "../config/sdkConfigStore";
import type { FrakClient, GetMerchantInformationReturnType } from "../types";
import { withCache } from "../utils/cache";
import { getMerchantRewards } from "./getMerchantRewards";

/**
 * Fetch the current merchant information (name, domain, rewards).
 *
 * Read from the merchant config and the backend directly, so it does not wait
 * for the wallet iframe. Results are cached in memory for 30 seconds by default,
 * and concurrent calls are deduplicated.
 *
 * @param _client - Not read; kept so existing calls keep compiling
 * @param options - Optional cache configuration
 * @param options.cacheTime - Time in ms to cache the result. Default: 30_000 (30s). Set to 0 to disable.
 * @returns The merchant information including available reward tiers
 *
 * @see {@link @frak-labs/core-sdk!index.GetMerchantInformationReturnType | `GetMerchantInformationReturnType`} for the return type shape
 */
export async function getMerchantInformation(
    _client: FrakClient,
    options?: { cacheTime?: number }
): Promise<GetMerchantInformationReturnType> {
    return withCache(
        async () => {
            const id = await sdkConfigStore.resolveMerchantId();
            if (!id) {
                throw new FrakRpcError(
                    RpcErrorCodes.configError,
                    "The current merchant doesn't exist within the Frak ecosystem"
                );
            }

            const [name, rewards] = await Promise.all([
                merchantName(),
                getMerchantRewards(id),
            ]);
            return {
                id,
                onChainMetadata: {
                    name,
                    domain: window.location.host.replace(/^www\./, ""),
                },
                rewards,
            };
        },
        {
            cacheKey: "frak_getMerchantInformation",
            cacheTime: options?.cacheTime,
        }
    );
}

/** The client can exist before setup merged the config, so fall back to the warmed `/resolve` answer. */
async function merchantName(): Promise<string> {
    const config = sdkConfigStore.getConfig();
    if (config.isResolved) return config.name ?? "";
    return (await sdkConfigStore.resolve())?.sdkConfig?.name ?? "";
}
