import type { Session } from "@frak-labs/wallet-shared";
import type { Address } from "viem";
import type { UpgradePasskey } from "./buildUpgradeCalls";

/** The wallet and passkey of a session signing locally; paired and ECDSA sessions have none. */
export function getLocalPasskey(
    session: Session | null | undefined
): { wallet: Address; passkey: UpgradePasskey } | null {
    if (!session) return null;
    if (session.type === "ecdsa" || session.type === "distant-webauthn") {
        return null;
    }
    return {
        wallet: session.address,
        passkey: {
            authenticatorId: session.authenticatorId,
            publicKey: session.publicKey,
        },
    };
}
