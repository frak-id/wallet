import {
    authenticatedWalletApi,
    currentViemClient,
    getSafeSession,
    getWalletWebAuthNModules,
    recordError,
    trackEvent,
} from "@frak-labs/wallet-shared";
import { useMutation } from "@tanstack/react-query";
import type { Address } from "viem";
import { waitForTransactionReceipt } from "viem/actions";
import { walletUpgradeKey } from "@/module/wallet-upgrade/queryKeys/walletUpgrade";
import {
    buildUpgradeCalls,
    type UpgradePasskey,
} from "@/module/wallet-upgrade/utils/buildUpgradeCalls";
import { legacyWalletReader } from "@/module/wallet-upgrade/utils/legacyWalletReader";
import { getLocalPasskey } from "@/module/wallet-upgrade/utils/localPasskey";
import { buildMergeBundlerClient } from "@/module/walletMerge/utils/buildMergeBundlerClient";

const RECEIPT_WAIT_TIMEOUT_MS = 30_000;

async function fetchBackendPasskeys() {
    const { data, error } = await authenticatedWalletApi.auth.passkeys.get();
    if (error) throw error;
    return data.passkeys;
}

async function isUpgraded(wallet: Address, passkey: UpgradePasskey) {
    const modules = await getWalletWebAuthNModules({ wallet, passkey });
    return modules?.generation === "current";
}

/**
 * Sends the userOp moving a legacy wallet onto the patched validator and waits for it.
 * A failed wait re-reads the wallet's modules: if it is already upgraded the userOp
 * landed out of band. Returns the number of calls sent.
 */
async function sendUpgrade({
    wallet,
    passkey,
    deployed,
}: {
    wallet: Address;
    passkey: UpgradePasskey;
    deployed: boolean;
}) {
    const calls = await buildUpgradeCalls({
        wallet,
        deployed,
        sessionPasskey: passkey,
        // Without the full list the wallet's other devices lose access
        backendPasskeys: deployed ? await fetchBackendPasskeys() : [],
        reader: legacyWalletReader,
    });
    const bundler = await buildMergeBundlerClient({
        address: wallet,
        authenticatorId: passkey.authenticatorId,
        publicKey: passkey.publicKey,
        transport: "local",
    });
    const userOpHash = await bundler.sendUserOperation({ calls });
    try {
        const userOpReceipt = await bundler.waitForUserOperationReceipt({
            hash: userOpHash,
            timeout: RECEIPT_WAIT_TIMEOUT_MS,
        });
        if (!userOpReceipt.success) {
            throw new Error("Wallet upgrade userOp reverted");
        }
        // Our RPC must see the block before the detection query re-reads it
        await waitForTransactionReceipt(currentViemClient, {
            hash: userOpReceipt.receipt.transactionHash,
            timeout: RECEIPT_WAIT_TIMEOUT_MS,
        });
    } catch (error) {
        if (!(await isUpgraded(wallet, passkey))) throw error;
    }
    return calls.length;
}

/** Upgrades the connected local passkey wallet; a no-op once it is on the patched validator. */
export function useUpgradeWallet() {
    return useMutation({
        mutationKey: walletUpgradeKey.upgrade,
        // A reopened modal must queue behind an in-flight upgrade, never race its nonce
        scope: { id: "wallet-upgrade" },
        gcTime: 0,
        mutationFn: async (_: undefined, { client }) => {
            const local = getLocalPasskey(getSafeSession());
            if (!local) throw new Error("Wallet upgrade needs a local passkey");
            const { wallet, passkey } = local;

            const modules = await getWalletWebAuthNModules({ wallet, passkey });
            if (modules?.generation === "legacy") {
                const callCount = await sendUpgrade({
                    wallet,
                    passkey,
                    deployed: modules.deployed,
                });
                trackEvent("wallet_upgrade_succeeded", {
                    call_count: callCount,
                });
            }

            client.setQueryData(walletUpgradeKey.detection(wallet), false);
            await client.invalidateQueries({
                queryKey: walletUpgradeKey.detection(wallet),
                refetchType: "none",
            });
        },
        onError: (error) => {
            recordError(error, { context: { stage: "wallet_upgrade" } });
            trackEvent("wallet_upgrade_failed");
        },
    });
}
