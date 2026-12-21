import { startEarlyRequests } from "@frak-labs/core-sdk";

const loaderUrl = `https://cdn.jsdelivr.net/npm/@frak-labs/components@${process.env.SDK_VERSION}/cdn/loader.js`;

// `ep` is es-module-shims' "already processed" flag; the loader's preload helper sets it too.
function preload(file: string): void {
    const href = new URL(file, loaderUrl).href;
    if (document.querySelector(`link[rel=modulepreload][href='${href}']`)) {
        return;
    }
    document.head.append(
        Object.assign(document.createElement("link"), {
            rel: "modulepreload",
            ep: true,
            href,
        })
    );
}

function startEarly(): void {
    const config = window.FrakSetup?.config;
    if (!config || !startEarlyRequests(config)) {
        return;
    }
    for (const [tag, files] of Object.entries(__FRAK_SHIM_PRELOADS__)) {
        if (document.querySelector(tag)) {
            files.forEach(preload);
        }
    }
}

import(loaderUrl);
startEarly();
