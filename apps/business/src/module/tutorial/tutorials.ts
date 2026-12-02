import type { SupportedLang } from "@/i18n/config";
import createSalesCampaignEn from "./assets/create-sales-campaign.en.mp4";
import createSalesCampaignFr from "./assets/create-sales-campaign.fr.mp4";
import shopifySetupEn from "./assets/shopify-setup.en.mp4";
import shopifySetupFr from "./assets/shopify-setup.fr.mp4";
import welcomeTourEn from "./assets/welcome-tour.en.mp4";
import welcomeTourFr from "./assets/welcome-tour.fr.mp4";

export const tutorials = [
    {
        id: "welcomeTour",
        video: { fr: welcomeTourFr, en: welcomeTourEn },
    },
    {
        id: "createSalesCampaign",
        video: { fr: createSalesCampaignFr, en: createSalesCampaignEn },
    },
] as const satisfies ReadonlyArray<{
    id: string;
    video: Record<SupportedLang, string>;
}>;

// Played on /guide/shopify, kept out of `tutorials` so /guide shows no card for it.
export const shopifySetupVideo = {
    fr: shopifySetupFr,
    en: shopifySetupEn,
} satisfies Record<SupportedLang, string>;
