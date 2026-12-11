import { log } from "@backend-infrastructure";
import { HttpError } from "@backend-utils";
import { legacyKernelAddresses } from "@frak-labs/app-essentials";
import { currentChainId } from "@frak-labs/app-essentials/blockchain";
import type { Address, Hex } from "viem";
import type { StaticWalletSdkTokenDto } from "../../domain/auth/models/WalletSessionDto";
import type { AuthenticatorRepository } from "../../domain/auth/repositories/AuthenticatorRepository";
import type {
    MintForCredentialResult,
    WalletJwtService,
} from "../../domain/auth/services/WalletJwtService";
import type { WalletSdkSessionService } from "../../domain/auth/services/WalletSdkSessionService";
import type { WebAuthNService } from "../../domain/auth/services/WebAuthNService";
import type { AuthenticatorWalletBindingSelect } from "../../domain/identity/db/schema";
import type { WalletBindingRepository } from "../../domain/identity/repositories/WalletBindingRepository";
import type { IdentityOrchestrator } from "./IdentityOrchestrator";

type Pubkey = { x: Hex; y: Hex };

/**
 * Turns a verified WebAuthn credential into a wallet session. The active
 * binding row on the current chain is the only correct wallet source —
 * deterministic derivation returns the pre-merge address — and is back-filled
 * from the pubkey when a legacy credential has no binding row yet.
 */
export class WalletSessionOrchestrator {
    constructor(
        private readonly walletBindingRepository: WalletBindingRepository,
        private readonly authenticatorRepository: AuthenticatorRepository,
        private readonly webAuthNService: WebAuthNService,
        private readonly walletJwtService: WalletJwtService,
        private readonly walletSdkSessionService: WalletSdkSessionService,
        private readonly identityOrchestrator: Pick<
            IdentityOrchestrator,
            "resolve"
        >
    ) {}

    /** SDK JWT for `wallet`, carrying its identity group (the PostHog person) when it resolves. */
    async mintSdkJwt(params: {
        wallet: Address;
        additionalData?: StaticWalletSdkTokenDto["additionalData"];
    }): Promise<{ token: string; expires: number }> {
        return this.walletSdkSessionService.generateSdkJwt({
            ...params,
            identityGroupId: await this.identityGroupIdFor(params.wallet),
        });
    }

    /** Analytics only: a failed lookup mints a token without the claim rather than failing the session. */
    private async identityGroupIdFor(
        wallet: Address
    ): Promise<string | undefined> {
        try {
            const { groupId } = await this.identityOrchestrator.resolve({
                type: "wallet",
                value: wallet,
            });
            return groupId;
        } catch (err) {
            log.warn({ err, wallet }, "No identity group for the SDK JWT");
            return undefined;
        }
    }

    /**
     * Resolve the wallet currently owned by the verified credential and
     * mint a fresh session for it.
     *
     * Failure model:
     *  - `getActiveBinding` throws + `fallbackWallet` supplied → swallow,
     *    use the caller-provided address. Register opts into this so a
     *    transient postgres hiccup never loses a verified passkey.
     *  - `getActiveBinding` throws + no fallback → propagate. Login/SDK
     *    fail closed: silently reviving a stale loser-wallet address after
     *    a merge is the failure mode we're guarding against.
     *  - `seedInitialBinding` errors are ALWAYS swallowed with `log.warn`.
     *    The seed is idempotent via the partial unique index and the next
     *    login will retry — a transient failure must not break the
     *    in-flight ceremony.
     */
    async sessionForVerifiedCredential(params: {
        credentialId: string;
        publicKey: Pubkey;
        transports?: string[];
        fallbackWallet?: Address;
    }): Promise<MintForCredentialResult> {
        const walletAddress = await this.resolveWalletForVerifiedCredential({
            credentialId: params.credentialId,
            publicKey: params.publicKey,
            fallbackWallet: params.fallbackWallet,
        });

        return this.walletJwtService.mintForCredential({
            authenticatorId: params.credentialId,
            walletAddress,
            publicKey: params.publicKey,
            transports: params.transports,
            identityGroupId: await this.identityGroupIdFor(walletAddress),
        });
    }

    /**
     * Mint a session for a credential against a caller-supplied wallet
     * address, bypassing the binding table. Used by the wallet-merge
     * orchestrator after a successful settle — the winner address has
     * already been established by the ceremony and consulting the binding
     * table again would either round-trip the same value or race a fresh
     * concurrent merge.
     *
     * Fetches pubkey + transports from the authenticator repository so
     * callers only have to supply the (credentialId, walletAddress) pair.
     */
    async mintSessionForExplicitWallet(params: {
        credentialId: string;
        walletAddress: Address;
    }): Promise<MintForCredentialResult> {
        const credential = await this.authenticatorRepository.getByCredentialId(
            params.credentialId
        );
        if (!credential) {
            throw HttpError.notFound(
                "WALLET_SESSION_CREDENTIAL_NOT_FOUND",
                `No authenticator row for ${params.credentialId}`
            );
        }
        return this.walletJwtService.mintForCredential({
            authenticatorId: params.credentialId,
            walletAddress: params.walletAddress,
            publicKey: credential.publicKey,
            transports: credential.transports,
            identityGroupId: await this.identityGroupIdFor(
                params.walletAddress
            ),
        });
    }

    /**
     * Wallet-address resolution for a verified credential. Three branches:
     *  - active binding exists → use binding address (post-merge correct).
     *  - active binding lookup throws → see failure model on
     *    {@link sessionForVerifiedCredential}.
     *  - no active binding → the authenticator's stored wallet (else a
     *    legacy-validator derivation) + best-effort seed.
     *
     * Public because callers that need the resolved wallet without minting
     * a session (e.g. `POST /sdk/fromWebAuthNSignature` verifying that a
     * credential resolves to a claimed wallet) share the same invariant.
     */
    async resolveWalletForVerifiedCredential(params: {
        credentialId: string;
        publicKey: Pubkey;
        fallbackWallet?: Address;
    }): Promise<Address> {
        let activeBinding: AuthenticatorWalletBindingSelect | null;
        try {
            activeBinding = await this.walletBindingRepository.getActiveBinding(
                {
                    credentialId: params.credentialId,
                    chainId: currentChainId,
                }
            );
        } catch (error) {
            if (params.fallbackWallet === undefined) {
                // No fallback → propagate. A silent fallback to derivation
                // could revive a stale loser-wallet address after a merge.
                throw error;
            }
            log.warn(
                { err: error, credentialId: params.credentialId },
                "WalletSession: getActiveBinding failed, using caller fallback"
            );
            return params.fallbackWallet;
        }

        if (activeBinding) {
            return activeBinding.smartWalletAddress;
        }

        // No binding row yet (pre-backfill, or registered before the seed
        // landed). The pubkey alone is ambiguous between validator
        // generations, so prefer the address register stored (or computed);
        // rows without one predate the patched validator. Seed errors are non-fatal.
        const authenticator =
            await this.authenticatorRepository.getByCredentialId(
                params.credentialId
            );
        const derived =
            authenticator?.smartWalletAddress ??
            params.fallbackWallet ??
            (await this.webAuthNService.getWalletAddress({
                authenticatorId: params.credentialId,
                pubKey: params.publicKey,
                validator: legacyKernelAddresses.webAuthNValidator,
            }));
        try {
            await this.walletBindingRepository.seedInitialBinding({
                credentialId: params.credentialId,
                chainId: currentChainId,
                smartWalletAddress: derived,
            });
        } catch (error) {
            log.warn(
                error,
                "WalletSession: unable to seed initial binding (will retry next login)"
            );
        }
        return derived;
    }
}
