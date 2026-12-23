import { books, heroBookId } from "@/data/books";
import { personas } from "@/data/personas";
import { clock } from "@/data/rewards";
import type { WalletPhase } from "@/surfaces/contracts";

export type RewardStatus = "settled" | "consumed";

export type RewardTag =
    | { kind: "referralOf"; name: string }
    | { kind: "welcomeBonus" };

export type PhaseReward = {
    amount: number;
    /** Time of day the reward was created, shown as "Today, 21:07". */
    time: string;
    tag: RewardTag;
};

const heroBook = books[heroBookId];

export const phaseRewards: Record<WalletPhase, PhaseReward> = {
    "referrer-earned": {
        amount: heroBook.referrerReward,
        time: clock.ines,
        tag: { kind: "referralOf", name: personas.ines.firstName },
    },
    "referee-earned": {
        amount: heroBook.refereeReward,
        time: clock.ines,
        tag: { kind: "welcomeBonus" },
    },
};
