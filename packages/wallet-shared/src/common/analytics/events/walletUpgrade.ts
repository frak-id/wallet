/** The blocking migration of a wallet from the legacy WebAuthN validator to the patched one. */
export type WalletUpgradeEventMap = {
    wallet_upgrade_viewed: undefined;
    wallet_upgrade_succeeded: { call_count: number };
    wallet_upgrade_failed: undefined;
};
