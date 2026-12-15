import type { Language } from "@frak-labs/core-sdk";

export type ButtonShareCopy = {
    text: string;
    /** Replaces both amounts in the button's accessible name during a promotion. */
    promotedReward: string;
};

export const buttonShareCopy: Record<Language, ButtonShareCopy> = {
    en: {
        text: "Share & earn {REWARD}!",
        promotedReward: "{REWARD} instead of {REGULAR}",
    },
    fr: {
        text: "Partagez et gagnez {REWARD} !",
        promotedReward: "{REWARD} au lieu de {REGULAR}",
    },
};
