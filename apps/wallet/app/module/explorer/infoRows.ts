import type { TFunction } from "i18next";
import type { CampaignView } from "./campaignView";

export type InfoRowModel = {
    kind: "endDate" | "availability" | "minPurchase" | "productScope";
    label: string;
    value?: string;
};

export function infoRows(view: CampaignView, t: TFunction): InfoRowModel[] {
    const availability =
        view.isImmediate || view.pendingDays == null
            ? t("explorer.detail.immediate")
            : t("explorer.detail.pendingDays", { count: view.pendingDays });
    const rows: (InfoRowModel | undefined)[] = [
        view.daysRemaining != null && view.formattedEndDate
            ? {
                  kind: "endDate",
                  label: t("explorer.detail.endsIn", {
                      count: view.daysRemaining,
                  }),
                  value: view.formattedEndDate,
              }
            : undefined,
        {
            kind: "availability",
            label: t("explorer.detail.earningsAvailability"),
            value: availability,
        },
        view.minPurchaseDisplay
            ? {
                  kind: "minPurchase",
                  label: t("explorer.detail.minPurchase"),
                  value: view.minPurchaseDisplay,
              }
            : undefined,
        view.hasProductScope
            ? {
                  kind: "productScope",
                  label: t("explorer.detail.productScopeNote"),
              }
            : undefined,
    ];
    return rows.filter((row) => row !== undefined);
}
