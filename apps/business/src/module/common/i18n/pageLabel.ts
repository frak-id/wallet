import type { TFunction } from "i18next";

export type PageKey =
    | "dashboard"
    | "campaigns"
    | "campaignsOverview"
    | "campaignsList"
    | "campaignsAffiliateReport"
    | "members"
    | "wallet"
    | "settings"
    | "billing"
    | "merchant"
    | "funding"
    | "setupStatus"
    | "push"
    | "pushCreate"
    | "internal"
    | "internalGame"
    | "internalBank"
    | "internalCashback"
    | "internalPromotions"
    | "internalSdkActivity"
    | "internalLookup"
    | "internalSetupCode";

export type SectionKey = "acquisition" | "preview" | "internal";

// Pages that ship a dedicated standalone title (h1) different from their
// sidebar/header nav label. Anything not in this set falls back to `nav`.
type PageWithTitle = "dashboard" | "members" | "campaignsList";

const PAGES_WITH_TITLE: ReadonlySet<PageKey> = new Set<PageKey>([
    "dashboard",
    "members",
    "campaignsList",
]);

export function pageNav(t: TFunction, key: PageKey): string {
    return t(`shell.pages.${key}.nav`);
}

export function pageTitle(t: TFunction, key: PageKey): string {
    if (PAGES_WITH_TITLE.has(key)) {
        return t(`shell.pages.${key as PageWithTitle}.title`);
    }
    return t(`shell.pages.${key}.nav`);
}

export function sectionLabel(t: TFunction, key: SectionKey): string {
    return t(`shell.sections.${key}`);
}
