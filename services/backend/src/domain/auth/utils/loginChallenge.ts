import { businessMetrics, log } from "@backend-infrastructure";
import { buildLoginChallengeSlots } from "@frak-labs/app-essentials";
import { type Hex, hexToString } from "viem";

/**
 * `/login` carries the challenge hex-encoded, `/ecdsaLogin` as the raw
 * string it embeds in the signed message. Encoding follows from the route.
 */
type LoginChallengeInput =
    | { route: "login"; challenge: Hex }
    | { route: "ecdsaLogin"; challenge: string };

/**
 * Freshness gate shared by `/login` and `/ecdsaLogin`: only a `frak-login:`
 * challenge for the current UTC hour ±1h is accepted.
 */
export function isFreshLoginChallenge({
    challenge,
    route,
}: LoginChallengeInput): boolean {
    // Decoding also folds hex-digit case, which the slot compare relies on.
    const text = route === "login" ? hexToString(challenge) : challenge;
    const isFresh = buildLoginChallengeSlots().includes(text);

    businessMetrics.loginChallenge(route, isFresh ? "fresh" : "stale");
    if (!isFresh) {
        // Most often a device whose clock drifted.
        log.warn(
            { route, challenge: text.slice(0, 64) },
            "Rejecting a login challenge outside its hour window"
        );
    }
    return isFresh;
}
