export type SdkIdentityFormValues = {
    name: string;
    logoUrl: string;
    homepageLink: string;
    currency: "" | "eur" | "usd" | "gbp";
    lang: "" | "en" | "fr";
    hidden: boolean;
};

export type CssFormValues = {
    css: string;
};

export type ComponentType = "buttonShare" | "postPurchase" | "banner";

export const COMPONENT_TYPES: ComponentType[] = [
    "buttonShare",
    "postPurchase",
    "banner",
];

// Editable tabs, mirroring the backend `LocalizableString` ({ default, en, fr }).
// `default` is the language-agnostic fallback (a bare string); `en`/`fr` override it.
export const SUPPORTED_WORDING_LANGS = ["default", "en", "fr"] as const;
export type WordingLang = (typeof SUPPORTED_WORDING_LANGS)[number];

// Languages a preset ships copy for (the `default` tier is never preset-authored).
const PRESET_LANGS = ["en", "fr"] as const;
export type PresetLang = (typeof PRESET_LANGS)[number];

// Empty string means "not set" for that tier; empties are dropped at save.
export type LocalizedText = Record<WordingLang, string>;

// Tier the style block writes for: the `default` literal, or a placement id.
// Only the default tier self-scopes; the backend wraps every other tier.
export type StyleTier = string;

// Padding and margin each carry one unit for the whole group (`pu` / `mu`);
// absent means px, so values stored before units existed still read back.
export const SPACING_UNITS = ["px", "%"] as const;
export type SpacingUnit = (typeof SPACING_UNITS)[number];

// The four weights a theme reliably ships; anything else risks the browser
// synthesising a face the merchant never sees in the dashboard.
export const FONT_WEIGHTS = [400, 500, 600, 700] as const;
export type FontWeight = (typeof FONT_WEIGHTS)[number];

// `none` is not the same as unset: a theme that uppercases its buttons only
// stops doing it when an explicit `text-transform:none` overrides it.
export const TEXT_TRANSFORMS = [
    "none",
    "uppercase",
    "lowercase",
    "capitalize",
] as const;
export type TextTransform = (typeof TEXT_TRANSFORMS)[number];

// One optional entry per style control; absent means the control is unset and
// emits nothing. Colours are hex, except `bg` which also takes `transparent`.
export type ButtonShareStyleValues = {
    bg?: string;
    fg?: string;
    bw?: number;
    bc?: string;
    fs?: number;
    fw?: FontWeight;
    tt?: TextTransform;
    py?: number;
    px?: number;
    pu?: SpacingUnit;
    mt?: number;
    mb?: number;
    ml?: number;
    mr?: number;
    mu?: SpacingUnit;
};

// InputNumber writes "" for an emptied number, so the form holds that too.
// Every codec entry point normalizes, so "" never reaches a declaration.
export type ButtonShareStyleFormValues = {
    [K in keyof ButtonShareStyleValues]: ButtonShareStyleValues[K] | "";
};

export type ButtonShareFormValues = {
    text: LocalizedText;
    noRewardText: LocalizedText;
    style: ButtonShareStyleFormValues;
    foreignCss: string;
};

export type PostPurchaseFormValues = {
    badgeText: LocalizedText;
    refereeText: LocalizedText;
    refereeNoRewardText: LocalizedText;
    referrerText: LocalizedText;
    referrerNoRewardText: LocalizedText;
    ctaText: LocalizedText;
    ctaNoRewardText: LocalizedText;
    claimCtaText: LocalizedText;
    imageUrl: string;
    css: string;
};

export type BannerFormValues = {
    referralTitle: LocalizedText;
    referralDescription: LocalizedText;
    referralCta: LocalizedText;
    inappTitle: LocalizedText;
    inappDescription: LocalizedText;
    inappCta: LocalizedText;
    pendingTitle: LocalizedText;
    pendingDescription: LocalizedText;
    pendingCta: LocalizedText;
    imageUrl: string;
    css: string;
};

// The two OS-share-sheet keys. Stored in `sdkConfig.translations` (a tiered
// key -> string dictionary), not in `components`, so this is its own form
// rather than a fourth `ComponentType`.
export const SHARING_TRANSLATION_KEYS = {
    title: "sharing.title",
    text: "sharing.text",
} as const;

export type SharingWordingFormValues = {
    title: LocalizedText;
    text: LocalizedText;
};

// Store-wide, so its own form rather than a `ComponentType`. `enabled` is
// the switch as shown: an unset stored value reads back as on.
export type RewardReminderFormValues = {
    enabled: boolean;
    position: "left" | "right";
    title: LocalizedText;
    description: LocalizedText;
    cta: LocalizedText;
};

// What the select offers; `all` is stored as no `rewardKind` at all.
export const REWARD_KIND_CHOICES = ["all", "subscription", "purchase"] as const;
export type RewardKindChoice = (typeof REWARD_KIND_CHOICES)[number];

export type ComponentSettingsFormValues = {
    targetInteraction: string;
    rewardKind: RewardKindChoice;
    buttonShare: ButtonShareFormValues;
    postPurchase: PostPurchaseFormValues;
    banner: BannerFormValues;
};
