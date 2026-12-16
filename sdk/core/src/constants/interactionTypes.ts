/**
 * The supported interaction type keys
 *
 * - `referral` - User arrived via a referral link
 * - `create_referral_link` - User created/shared a referral link
 * - `purchase` - User completed a purchase
 * - `referral_signup` - A referred user signed up
 * - `game_join` - User joined a game
 * - `custom` / `custom.${string}` - Custom interaction type defined per campaign
 *
 * @inline
 */
export type InteractionTypeKey =
    | "referral"
    | "create_referral_link"
    | "purchase"
    | "referral_signup"
    | "game_join"
    | "custom"
    | `custom.${string}`;
