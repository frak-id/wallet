/** Owner of every `kind='frak'` code and the implicit referrer of every user without one. Identical on every stage; never holds a wallet. */
export const FRAK_REFERRAL_IDENTITY_GROUP_ID =
    "00000000-0000-4000-8000-00000000f4a4";

/** An identity group younger than this is a newcomer: it earns the game join reward and the signup reward. */
export const NEWCOMER_WINDOW_MS = 24 * 60 * 60 * 1000;
