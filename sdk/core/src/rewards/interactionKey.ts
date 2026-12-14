import type { InteractionTypeKey } from "../constants/interactionTypes";

/** Narrows an untrusted value (URL param) to an {@link InteractionTypeKey}. */
export function parseInteractionTypeKey(
    value: unknown
): InteractionTypeKey | undefined {
    if (typeof value !== "string") return undefined;
    const known =
        KNOWN_KEYS.has(value) ||
        (value.startsWith("custom.") && value.length > "custom.".length);
    return known ? (value as InteractionTypeKey) : undefined;
}

/** Every key a campaign can carry, besides the `custom.` ones. */
const KNOWN_KEYS: ReadonlySet<string> = new Set<InteractionTypeKey>([
    "referral",
    "create_referral_link",
    "purchase",
    "referral_signup",
    "game_join",
    "custom",
]);
