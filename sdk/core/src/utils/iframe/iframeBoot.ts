import type { IFrameLifecycleEvent } from "../../types";

/**
 * What the page saw of the listener before the RPC client existed: the
 * listener's boot-time `connected` lands before the client listens.
 * @ignore
 */
export type IframeBootObservation = {
    createdAt: number;
    loadedAt?: number;
    listenerSeen: boolean;
    bootError?: string;
};

/**
 * Marks an iframe the `components.js` shim created, until `createIframe` adopts it.
 * @ignore
 */
export const SHIM_IFRAME_ATTRIBUTE = "data-frak-shim";

const GLOBAL_KEY = "__frakIframeBoot";

type IframeBootState = {
    observations: WeakMap<HTMLIFrameElement, IframeBootObservation>;
    stoppers: WeakMap<HTMLIFrameElement, () => void>;
};

declare global {
    interface Window {
        [GLOBAL_KEY]?: IframeBootState;
    }
}

// On `window`, not in module scope: the shim and the loader are separate bundles.
function bootState(): IframeBootState {
    window[GLOBAL_KEY] ??= {
        observations: new WeakMap(),
        stoppers: new WeakMap(),
    };
    return window[GLOBAL_KEY];
}

/**
 * Start watching an iframe before its `src` is set.
 * @ignore
 */
export function observeIframeBoot(
    iframe: HTMLIFrameElement,
    walletUrl: string
): void {
    const { observations, stoppers } = bootState();
    const walletOrigin = new URL(walletUrl).origin;
    const observation: IframeBootObservation = {
        createdAt: Date.now(),
        listenerSeen: false,
    };
    observations.set(iframe, observation);

    iframe.addEventListener(
        "load",
        () => {
            observation.loadedAt ??= Date.now();
        },
        { once: true }
    );

    const onMessage = (event: MessageEvent<unknown>) => {
        if (event.origin !== walletOrigin) return;
        if (event.source !== iframe.contentWindow) return;
        observation.listenerSeen = true;
        const data = event.data as Partial<IFrameLifecycleEvent> | null;
        if (typeof data !== "object" || data === null) return;
        if (data.iframeLifecycle === "boot-error") {
            const message = (data.data as { message?: unknown } | undefined)
                ?.message;
            if (typeof message === "string") {
                observation.bootError = message.slice(0, 200);
            }
            return;
        }
        if (data.iframeLifecycle === "connected") {
            stopIframeBootObservation(iframe);
        }
    };
    window.addEventListener("message", onMessage);
    stoppers.set(iframe, () =>
        window.removeEventListener("message", onMessage)
    );
}

/** @ignore */
export function stopIframeBootObservation(iframe: HTMLIFrameElement): void {
    const { stoppers } = bootState();
    stoppers.get(iframe)?.();
    stoppers.delete(iframe);
}

/** @ignore */
export function getIframeBootObservation(
    iframe: HTMLIFrameElement
): IframeBootObservation | undefined {
    return bootState().observations.get(iframe);
}
