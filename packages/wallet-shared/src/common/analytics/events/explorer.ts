/**
 * Wallet explorer event map.
 *
 * Sourced from the `/explorer` route in `apps/wallet`. Used by the
 * business dashboard funnel as the per-merchant impressions denominator
 * — replaces the legacy `screen_view` + `path startsWith /explorer`
 * proxy which could not be scoped to a merchant.
 *
 * `explorer_card_viewed` is fired once per `ExplorerCard` mount when the
 * card first crosses the viewport visibility threshold. Repeat views in
 * the same scroll session are intentionally not counted; the observer
 * disconnects after the first hit.
 */
export type ExplorerEventMap = {
    explorer_card_viewed: {
        merchant_id: string;
    };
    /** "Acheter chez …" in the detail sheet: web button or iOS 26 native one. */
    explorer_shop_clicked: {
        merchant_id: string;
    };
    /** The wallet-home promotion card's button to the Explorer. */
    promotion_home_card_clicked: { code: string };
    /** The once-per-promotion launch screen opened on this device. */
    promotion_screen_viewed: { code: string };
    promotion_screen_closed: { code: string; action: "explorer" | "close" };
};
