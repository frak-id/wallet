import type { SupportedLang } from "@/i18n/config";
import createSalesCampaignEn from "./assets/create-sales-campaign.en.mp4";
import createSalesCampaignFr from "./assets/create-sales-campaign.fr.mp4";
import shopifyAmbassadorEn from "./assets/shopify-ambassador.en.mp4";
import shopifyAmbassadorFr from "./assets/shopify-ambassador.fr.mp4";
import shopifyAppearanceEn from "./assets/shopify-appearance.en.mp4";
import shopifyAppearanceFr from "./assets/shopify-appearance.fr.mp4";
import shopifyBannerEn from "./assets/shopify-banner.en.mp4";
import shopifyBannerFr from "./assets/shopify-banner.fr.mp4";
import shopifyCustomerShareEn from "./assets/shopify-customer-share.en.mp4";
import shopifyCustomerShareFr from "./assets/shopify-customer-share.fr.mp4";
import shopifySetupEn from "./assets/shopify-setup.en.mp4";
import shopifySetupFr from "./assets/shopify-setup.fr.mp4";
import shopifyShareButtonEn from "./assets/shopify-share-button.en.mp4";
import shopifyShareButtonFr from "./assets/shopify-share-button.fr.mp4";
import shopifyThankYouEn from "./assets/shopify-thank-you.en.mp4";
import shopifyThankYouFr from "./assets/shopify-thank-you.fr.mp4";
import welcomeTourEn from "./assets/welcome-tour.en.mp4";
import welcomeTourFr from "./assets/welcome-tour.fr.mp4";

type TutorialVideo = {
    id: string;
    video: Record<SupportedLang, string>;
    // Second shown as the card thumbnail; the takes differ in length per language.
    thumbAt: Record<SupportedLang, number>;
    // Shopify recordings carry their own rounded admin frame, so they play inside a bezel.
    framed: boolean;
};

export const tutorials = [
    {
        id: "welcomeTour",
        video: { fr: welcomeTourFr, en: welcomeTourEn },
        thumbAt: { fr: 6, en: 6 },
        framed: false,
    },
    {
        id: "createSalesCampaign",
        video: { fr: createSalesCampaignFr, en: createSalesCampaignEn },
        thumbAt: { fr: 6, en: 6 },
        framed: false,
    },
] as const satisfies readonly TutorialVideo[];

export const shopifySetupVideo = {
    fr: shopifySetupFr,
    en: shopifySetupEn,
} satisfies Record<SupportedLang, string>;

export const shopifyThemeTutorials = [
    {
        id: "shopifyShareButton",
        video: { fr: shopifyShareButtonFr, en: shopifyShareButtonEn },
        thumbAt: { fr: 30, en: 30 },
        framed: true,
    },
    {
        id: "shopifyBanner",
        video: { fr: shopifyBannerFr, en: shopifyBannerEn },
        thumbAt: { fr: 30, en: 30 },
        framed: true,
    },
] as const satisfies readonly TutorialVideo[];

export const shopifyMoreTutorials = [
    {
        id: "shopifyAmbassador",
        video: { fr: shopifyAmbassadorFr, en: shopifyAmbassadorEn },
        thumbAt: { fr: 20, en: 26 },
        framed: true,
    },
    {
        id: "shopifyAppearance",
        video: { fr: shopifyAppearanceFr, en: shopifyAppearanceEn },
        thumbAt: { fr: 34, en: 34 },
        framed: true,
    },
    {
        id: "shopifyThankYou",
        video: { fr: shopifyThankYouFr, en: shopifyThankYouEn },
        thumbAt: { fr: 24, en: 24 },
        framed: true,
    },
    {
        id: "shopifyCustomerShare",
        video: { fr: shopifyCustomerShareFr, en: shopifyCustomerShareEn },
        thumbAt: { fr: 6, en: 6 },
        framed: true,
    },
] as const satisfies readonly TutorialVideo[];

export type Tutorial =
    | (typeof tutorials)[number]
    | (typeof shopifyThemeTutorials)[number]
    | (typeof shopifyMoreTutorials)[number];
