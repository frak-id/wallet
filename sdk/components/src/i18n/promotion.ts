import type { Language } from "@frak-labs/core-sdk";

/** `{REWARD}` is the boosted amount, `{REGULAR}` the brand's own, `{DATE}` the last day. */
export type PromotionCopy = {
    christmasTitle: string;
    genericTitle: string;
    doubled: string;
    doubledTiered: string;
    /** Also carries `{MULTIPLIER}`. */
    multiplied: string;
    multipliedTiered: string;
};

export const promotionCopy: Record<Language, PromotionCopy> = {
    en: {
        christmasTitle: "Christmas special",
        genericTitle: "Special offer",
        doubled:
            "Frak doubles your rewards: {REWARD} instead of {REGULAR}, until {DATE}.",
        doubledTiered:
            "Frak doubles your rewards: up to {REWARD} instead of {REGULAR}, until {DATE}.",
        multiplied:
            "Frak multiplies your rewards by {MULTIPLIER}: {REWARD} instead of {REGULAR}, until {DATE}.",
        multipliedTiered:
            "Frak multiplies your rewards by {MULTIPLIER}: up to {REWARD} instead of {REGULAR}, until {DATE}.",
    },
    fr: {
        christmasTitle: "Offre spéciale Noël",
        genericTitle: "Offre spéciale",
        doubled:
            "Frak double vos gains\u00a0: {REWARD} au lieu de {REGULAR}, jusqu'au {DATE}.",
        doubledTiered:
            "Frak double vos gains\u00a0: jusqu'à {REWARD} au lieu de {REGULAR}, jusqu'au {DATE}.",
        multiplied:
            "Frak multiplie vos gains par {MULTIPLIER}\u00a0: {REWARD} au lieu de {REGULAR}, jusqu'au {DATE}.",
        multipliedTiered:
            "Frak multiplie vos gains par {MULTIPLIER}\u00a0: jusqu'à {REWARD} au lieu de {REGULAR}, jusqu'au {DATE}.",
    },
};
