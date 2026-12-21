import type { SdkResolvedConfig } from "@frak-labs/core-sdk";

declare global {
    namespace NodeJS {
        interface ProcessEnv {
            SDK_VERSION: string;
        }
    }

    const process: { env: NodeJS.ProcessEnv };

    /** The shim build's table, from `cdn/shim-preloads.json`. */
    const __FRAK_SHIM_PRELOADS__: Readonly<Record<string, readonly string[]>>;

    interface WindowEventMap {
        "frak:config": CustomEvent<SdkResolvedConfig>;
    }
}
