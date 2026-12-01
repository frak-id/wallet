import { JwtContext } from "@backend-infrastructure";
import type { Address, Hex } from "viem";
import type { WalletSdkSessionService } from "./WalletSdkSessionService";

type MintForCredentialArgs = {
    /** WebAuthn credential id of the passkey the user is authenticating with. */
    authenticatorId: string;
    /**
     * Smart-wallet address the freshly minted session should resolve to. May
     * differ from the credential's deterministically-derived address — for
     * example after a wallet merge has repointed the credential's binding
     * to a different (winner) wallet.
     */
    walletAddress: Address;
    publicKey: { x: Hex; y: Hex };
    transports?: string[];
    /** Carried by the SDK JWT for analytics; omitted when it could not be resolved. */
    identityGroupId?: string;
};

export type MintForCredentialResult = {
    token: string;
    sdkJwt: { token: string; expires: number };
    type: "webauthn";
    address: Address;
    authenticatorId: string;
    publicKey: { x: Hex; y: Hex };
    transports?: string[];
};

/**
 * Pure JWT-mint primitive for a `(credential, wallet)` pair, owning the
 * wallet-JWT + SDK-companion-JWT pairing and the `WalletAuthResponseDto`
 * shape. Wallet resolution lives one layer up in `WalletSessionOrchestrator`,
 * the entry point API handlers should call.
 */
export class WalletJwtService {
    constructor(private readonly sdkSessionService: WalletSdkSessionService) {}

    async mintForCredential({
        authenticatorId,
        walletAddress,
        publicKey,
        transports,
        identityGroupId,
    }: MintForCredentialArgs): Promise<MintForCredentialResult> {
        const token = await JwtContext.wallet.sign({
            type: "webauthn",
            address: walletAddress,
            authenticatorId,
            publicKey,
            transports,
            sub: walletAddress,
        });

        const sdkJwt = await this.sdkSessionService.generateSdkJwt({
            wallet: walletAddress,
            identityGroupId,
        });

        return {
            token,
            sdkJwt,
            type: "webauthn",
            address: walletAddress,
            authenticatorId,
            publicKey,
            transports,
        };
    }
}
