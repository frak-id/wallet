import { registerWebComponent } from "@/webcomponent/registerWebComponent";
import { Banner } from "./Banner";
import type { BannerProps } from "./types";

export { Banner };

/**
 * Custom element interface for `<frak-banner>`.
 * Combines standard {@link HTMLElement} with {@link BannerProps}.
 */
export interface BannerElement extends HTMLElement, BannerProps {}

declare global {
    interface HTMLElementTagNameMap {
        "frak-banner": BannerElement;
    }
}

registerWebComponent(
    Banner,
    "frak-banner",
    [
        "placement",
        "classname",
        "interaction",
        "rewardKind",
        "products",
        "referralTitle",
        "referralDescription",
        "referralCta",
        "inappTitle",
        "inappDescription",
        "inappCta",
        "pendingTitle",
        "pendingDescription",
        "pendingCta",
        "preview",
        "previewMode",
        "imageUrl",
        "allowInappRedirect",
    ],
    {
        shadow: false,
    }
);
