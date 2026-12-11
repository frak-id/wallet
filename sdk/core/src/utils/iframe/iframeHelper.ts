import { initClientId } from "../../config/clientId";
import {
    getBackendUrl,
    getWalletUrl,
    setEnvironment,
} from "../../config/environment";
import type { FrakWalletSdkConfig, ListenerPreloadOption } from "../../types";
import { getSdkAnalytics } from "../analytics/sdkAnalytics";
import {
    getIframeBootObservation,
    observeIframeBoot,
    SHIM_IFRAME_ATTRIBUTE,
    stopIframeBootObservation,
} from "./iframeBoot";

/**
 * Base props for the iframe
 * @ignore
 */
export const baseIframeProps = {
    id: "frak-wallet",
    name: "frak-wallet",
    title: "Frak Wallet",
    allow: "publickey-credentials-get *; clipboard-write; web-share *",
    style: {
        width: "0",
        height: "0",
        border: "0",
        position: "absolute",
        zIndex: 2000001,
        top: "-1000px",
        left: "-1000px",
        colorScheme: "auto",
    },
};

/** An event, not module state: the replaced client may come from another SDK bundle. */
export const IFRAME_REPLACED_EVENT = "frak:iframe-replaced";

/**
 * Create the Frak iframe
 * @param args
 * @param args.config - The configuration object containing iframe options.
 */
export async function createIframe({
    config,
}: {
    config?: FrakWalletSdkConfig;
}): Promise<HTMLIFrameElement | undefined> {
    // Publish the environment before anything reads it back: `initClientId`
    // below already needs the backend origin.
    const walletUrl = setEnvironment(config?.env).wallet;

    const alreadyCreatedIFrame = document.querySelector<HTMLIFrameElement>(
        `#${baseIframeProps.id}`
    );

    if (alreadyCreatedIFrame) {
        const adopted = adoptShimIframe(alreadyCreatedIFrame, walletUrl);
        if (adopted) return adopted;
        stopIframeBootObservation(alreadyCreatedIFrame);
        alreadyCreatedIFrame.dispatchEvent(new Event(IFRAME_REPLACED_EVENT));
        alreadyCreatedIFrame.remove();
    }

    const iframe = createHiddenListenerIframe();

    // For partner sites whose <head> does not warm them.
    preconnect(walletUrl, false);
    preconnect(getBackendUrl(), true);

    // Key generation happens here, once ever per browser, before `iframe.src`
    // is assigned — every other `getClientId()` call site runs after this
    // resolves and reads the populated module cache. Uses the resolved value
    // directly rather than a follow-up `getClientId()` call, since the
    // listener URL must never carry `clientId=undefined`; on failure the
    // iframe is built without the param and falls back to the persisted store.
    const clientId = await initClientId().catch((error) => {
        console.warn("[Frak SDK] Unable to derive a client id", error);
        return undefined;
    });

    observeIframeBoot(iframe, walletUrl);
    // Set src BEFORE appending to DOM to avoid about:blank load event
    iframe.src = buildListenerUrl({
        walletUrl,
        clientId,
        sessionId: getSdkAnalytics()?.sessionId,
        preload: config?.preload,
    });

    return new Promise((resolve) => {
        iframe.addEventListener("load", () => resolve(iframe));
        document.body.appendChild(iframe);
    });
}

/**
 * The hidden, not yet loaded listener iframe; the shim and `createIframe` must build the same one.
 * @ignore
 */
export function createHiddenListenerIframe(): HTMLIFrameElement {
    const iframe = document.createElement("iframe");
    iframe.id = baseIframeProps.id;
    iframe.name = baseIframeProps.name;
    iframe.allow = baseIframeProps.allow;
    iframe.style.zIndex = baseIframeProps.style.zIndex.toString();
    changeIframeVisibility({ iframe, isVisible: false });
    return iframe;
}

/** Once only: the marker goes, so a retry after a failed handshake builds a fresh iframe. */
function adoptShimIframe(
    iframe: HTMLIFrameElement,
    walletUrl: string
): Promise<HTMLIFrameElement> | undefined {
    if (!iframe.hasAttribute(SHIM_IFRAME_ATTRIBUTE)) return;
    const observation = getIframeBootObservation(iframe);
    if (!observation) return;
    if (new URL(iframe.src).origin !== new URL(walletUrl).origin) return;

    iframe.removeAttribute(SHIM_IFRAME_ATTRIBUTE);
    // Derived while the listener loads; `createIFrameFrakClient` awaits the same memoised promise.
    initClientId().catch(() => {});
    if (observation.loadedAt !== undefined) return Promise.resolve(iframe);
    return new Promise((resolve) => {
        iframe.addEventListener("load", () => resolve(iframe), { once: true });
    });
}

/**
 * Build the listener iframe URL, shared with `@frak-labs/react-sdk`'s provider
 * so both emit the same one. A missing `clientId` or `sessionId` is omitted
 * rather than serialised as `"undefined"`; `preload` rides the hash, read by
 * `apps/listener/app/bootstrap.ts#setupPreloadHints`.
 */
export function buildListenerUrl({
    walletUrl = getWalletUrl(),
    clientId,
    sessionId,
    preload,
}: {
    walletUrl?: string;
    clientId?: string;
    /** The SDK analytics session, so listener events land in the same session. */
    sessionId?: string;
    preload?: ListenerPreloadOption[];
}): string {
    const params = new URLSearchParams();
    if (clientId) params.set("clientId", clientId);
    if (sessionId) params.set("sessionId", sessionId);
    const query = params.toString();
    const base = query
        ? `${walletUrl}/listener?${query}`
        : `${walletUrl}/listener`;
    if (!preload || preload.length === 0) return base;
    return `${base}#preload=${preload.join(",")}`;
}

/**
 * Change the visibility of the given iframe
 * @ignore
 */
export function changeIframeVisibility({
    iframe,
    isVisible,
}: {
    iframe: HTMLIFrameElement;
    isVisible: boolean;
}): void {
    if (!isVisible) {
        exitTopLayer(iframe);
        iframe.style.width = "0";
        iframe.style.height = "0";
        iframe.style.border = "0";
        iframe.style.position = "fixed";
        iframe.style.top = "-1000px";
        iframe.style.left = "-1000px";
        return;
    }

    iframe.style.position = "fixed";
    iframe.style.top = "0";
    iframe.style.left = "0";
    iframe.style.width = "100%";
    iframe.style.height = "100%";
    // Neutralises the UA popover box below. `background-color: Canvas` is the
    // load-bearing one: the listener page is transparent, so an opaque iframe
    // blanks the merchant page behind the overlay.
    iframe.style.backgroundColor = "transparent";
    iframe.style.border = "0";
    iframe.style.margin = "0";
    iframe.style.padding = "0";
    iframe.style.pointerEvents = "auto";
    enterTopLayer(iframe);
}

/**
 * Promote the overlay into the top layer, which no `z-index` can outrank:
 * merchant widgets pin the 2147483647 ceiling and load after us, so ties go to
 * them. The attribute is toggled rather than left on — `[popover]` while closed
 * is `display: none`, and the hidden iframe must stay live to serve RPC.
 */
function enterTopLayer(iframe: HTMLIFrameElement): void {
    if (typeof iframe.showPopover !== "function") return;
    // `show` arrives raw off the lifecycle channel and can repeat; a second
    // `showPopover()` throws, and the catch below would drop the promotion.
    if (iframe.hasAttribute("popover")) return;
    try {
        iframe.setAttribute("popover", "manual");
        iframe.showPopover();
    } catch {
        iframe.removeAttribute("popover");
    }
}

function exitTopLayer(iframe: HTMLIFrameElement): void {
    if (typeof iframe.hidePopover !== "function") return;
    try {
        // Throws when it was never shown; the attribute still has to go.
        iframe.hidePopover();
    } catch {}
    iframe.removeAttribute("popover");
}

/**
 * Find an iframe within window.opener by pathname
 *
 * When a popup is opened via window.open from an iframe, window.opener points to
 * the parent window, not the iframe itself. This utility searches through all frames
 * in window.opener to find an iframe matching the specified pathname.
 *
 * @param pathname - The pathname to search for (default: "/listener")
 * @returns The matching iframe window, or null if not found
 *
 * @example
 * ```typescript
 * // Find the default /listener iframe
 * const listenerIframe = findIframeInOpener();
 *
 * // Find a custom iframe
 * const customIframe = findIframeInOpener("/my-custom-iframe");
 * ```
 */
export function findIframeInOpener(pathname = "/listener"): Window | null {
    if (!window.opener) return null;

    const frameCheck = (frame: Window) => {
        try {
            return (
                frame.location.origin === window.location.origin &&
                frame.location.pathname === pathname
            );
        } catch {
            // Cross-origin frame, skip
            return false;
        }
    };

    // Check if the openner window is the right one
    if (frameCheck(window.opener)) return window.opener;

    // Search through frames in window.opener
    try {
        const frames = window.opener.frames;
        for (let i = 0; i < frames.length; i++) {
            if (frameCheck(frames[i])) {
                return frames[i];
            }
        }
        return null;
    } catch (error) {
        console.error(
            `[findIframeInOpener] Error finding iframe with pathname ${pathname}:`,
            error
        );
        return null;
    }
}

/**
 * Inject a `<link rel="preconnect">` for the given origin. Idempotent — browsers
 * de-duplicate preconnects per origin automatically, but we also guard on a data
 * attribute to avoid spamming the <head> in SPA re-inits. A socket is only reused
 * by requests in the same credentials mode, hence `crossOrigin`.
 */
function preconnect(url: string, crossOrigin: boolean): void {
    if (typeof document === "undefined") return;
    try {
        const origin = new URL(url).origin;
        const selector = `link[rel="preconnect"][data-frak-preconnect="${origin}"]`;
        if (document.head.querySelector(selector)) return;
        const link = document.createElement("link");
        link.rel = "preconnect";
        link.href = origin;
        if (crossOrigin) link.crossOrigin = "";
        link.dataset.frakPreconnect = origin;
        document.head.appendChild(link);
    } catch {
        // Invalid URL — nothing to preconnect.
    }
}
