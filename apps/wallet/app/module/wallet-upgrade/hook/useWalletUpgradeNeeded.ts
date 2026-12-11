import {
    getWalletWebAuthNModules,
    selectSession,
    sessionStore,
} from "@frak-labs/wallet-shared";
import { useQuery } from "@tanstack/react-query";
import { useStore } from "zustand";
import { walletUpgradeKey } from "@/module/wallet-upgrade/queryKeys/walletUpgrade";
import { getLocalPasskey } from "@/module/wallet-upgrade/utils/localPasskey";

/** Whether the local passkey wallet still signs through the legacy validator. */
export function useWalletUpgradeNeeded() {
    const session = useStore(sessionStore, selectSession);
    const local = getLocalPasskey(session);
    const wallet = local?.wallet;

    return useQuery({
        queryKey: walletUpgradeKey.detection(wallet),
        enabled: Boolean(local),
        meta: { storable: false },
        // A wallet never moves back to the legacy validator, and the upgrade writes `false` itself
        staleTime: Number.POSITIVE_INFINITY,
        queryFn: async () => {
            if (!local) return false;
            const modules = await getWalletWebAuthNModules({
                wallet: local.wallet,
                passkey: local.passkey,
            });
            return modules?.generation === "legacy";
        },
    });
}
