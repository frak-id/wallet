import { registerWebComponent } from "@/webcomponent/registerWebComponent";
import { ButtonWallet } from "./ButtonWallet";
import type { ButtonWalletProps } from "./types";

export { ButtonWallet };

/**
 * Custom element interface for `<frak-button-wallet>`.
 * Combines standard {@link HTMLElement} with {@link ButtonWalletProps}.
 */
export interface ButtonWalletElement extends HTMLElement, ButtonWalletProps {}

declare global {
    interface HTMLElementTagNameMap {
        "frak-button-wallet": ButtonWalletElement;
    }
}

// Register the ButtonWallet component
registerWebComponent(
    ButtonWallet,
    "frak-button-wallet",
    ["placement", "classname", "useReward", "targetInteraction", "rewardKind"],
    {
        shadow: true,
    }
);
