/**
 * lisez.com's book referral campaign: each book sets its own rewards
 * (`referrerReward` / `refereeReward` in `books.ts`).
 */
export const campaign = {
    /** Days lisez.com keeps a reward pending before it can be collected. */
    validationDays: 14,
} as const;

/** The evening the demo tells: Camille posts her story on the way home, Inès buys after dinner. */
export const clock = {
    camille: "18:42",
    ines: "21:07",
} as const;
