import type { Address } from "viem";

export namespace walletUpgradeKey {
    const base = "walletUpgrade" as const;

    export const detection = (wallet?: Address) =>
        [base, "detection", wallet ?? "none"] as const;

    export const upgrade = [base, "upgrade"] as const;
}
