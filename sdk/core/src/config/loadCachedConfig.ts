import type { FrakWalletSdkConfig, Language } from "../types/config";
import { pageScope } from "./earlyRequests";
import { sdkConfigStore } from "./sdkConfigStore";

/**
 * Scope the config store to this page's store and language, and publish what
 * that cache holds. Returns the language, which `/resolve` must reuse so the
 * fresh config lands under the same cache key.
 */
export function loadCachedConfig(
    config: FrakWalletSdkConfig
): Language | undefined {
    const { domain, lang } = pageScope(config);
    sdkConfigStore.setCacheScope(domain, lang);
    sdkConfigStore.reset();
    return lang;
}
