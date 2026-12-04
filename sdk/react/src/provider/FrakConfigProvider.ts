import { type FrakWalletSdkConfig, setEnvironment } from "@frak-labs/core-sdk";
import {
    type Context,
    createContext,
    createElement,
    type FunctionComponentElement,
    type PropsWithChildren,
    type ProviderProps,
    useState,
} from "react";

/**
 * The context that will keep the Frak Wallet SDK configuration
 * @ignore
 */
export const FrakConfigContext: Context<FrakWalletSdkConfig | undefined> =
    /* @__PURE__ */ createContext<FrakWalletSdkConfig | undefined>(undefined);

/**
 * Props to instantiate the Frak Wallet SDK configuration provider
 *
 * @group provider
 */
export type FrakConfigProviderProps = {
    /**
     * The wanted Frak configuration
     * @see {@link @frak-labs/core-sdk!index.FrakWalletSdkConfig | FrakWalletSdkConfig}
     */
    config: FrakWalletSdkConfig;
};

/**
 * Simple config provider for the Frak Wallet SDK
 *
 * Should be wrapped within a {@link @tanstack/react-query!QueryClientProvider | `QueryClientProvider`}
 *
 * @group provider
 *
 * @param parameters
 */
export function FrakConfigProvider(
    parameters: PropsWithChildren<FrakConfigProviderProps>
): FunctionComponentElement<ProviderProps<FrakWalletSdkConfig | undefined>> {
    const { children, config } = parameters;

    // Not an effect: children's own effects and queries run first and would
    // read the wrong stage from the core singleton. A state initializer is the
    // earliest hook that still runs once per provider, not per render.
    useState(() => setEnvironment(config.env));

    return createElement(
        FrakConfigContext.Provider,
        {
            value: {
                ...config,
                domain:
                    config.domain ??
                    (typeof window !== "undefined"
                        ? window.location.host
                        : undefined) ??
                    "not-found",
            },
        },
        children
    );
}
