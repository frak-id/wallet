import { useCallback } from "react";
import { type Lang, useLang, useT } from "@/i18n";
import { merchantMessages } from "../messages";

const GROUP_SEPARATOR: Record<Lang, string> = { fr: "\u00A0", en: "," };

export function useMerchantT() {
    return useT(merchantMessages);
}

/** Hand-rolled: `Intl` leaves 4-digit French numbers ungrouped ("1243"), lisez prints "1 243". */
export function useFormatNumber() {
    const lang = useLang();
    return useCallback(
        (value: number) =>
            String(value).replace(
                /\B(?=(\d{3})+(?!\d))/g,
                GROUP_SEPARATOR[lang]
            ),
        [lang]
    );
}

/** "2026-09-10" → "10/09/2026", the way lisez prints publication dates. */
export function formatPublished(iso: string): string {
    return iso.split("-").reverse().join("/");
}
