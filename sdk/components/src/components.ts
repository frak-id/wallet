import {
    baseIframeProps,
    buildListenerUrl,
    createHiddenListenerIframe,
    observeIframeBoot,
    SHIM_IFRAME_ATTRIBUTE,
    setEnvironment,
} from "@frak-labs/core-sdk";
import { resolveListenerPreload } from "./utils/dom/detectListenerPreloads";

// Every guard falls back to the loader creating the iframe itself.
function startListener(): void {
    const config = window.FrakSetup?.config;
    if (
        !config ||
        document.readyState === "loading" ||
        document.getElementById(baseIframeProps.id)
    ) {
        return;
    }

    const walletUrl = setEnvironment(config.env).wallet;
    const iframe = createHiddenListenerIframe();
    iframe.setAttribute(SHIM_IFRAME_ATTRIBUTE, "");

    observeIframeBoot(iframe, walletUrl);
    iframe.src = buildListenerUrl({
        walletUrl,
        preload: resolveListenerPreload(config),
    });
    document.body.appendChild(iframe);
}

const loaderUrl = `https://cdn.jsdelivr.net/npm/@frak-labs/components@${process.env.SDK_VERSION}/cdn/loader.js`;

try {
    startListener();
} finally {
    import(loaderUrl);
}
