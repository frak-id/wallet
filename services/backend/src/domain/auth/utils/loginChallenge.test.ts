import {
    buildCurrentLoginChallenge,
    buildCurrentLoginChallengeHex,
    buildMergeConsentChallenge,
} from "@frak-labs/app-essentials";
import { type Hex, stringToHex } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The shared backend mock predates `businessMetrics.loginChallenge`, so this
// file declares the slice of `@backend-infrastructure` the gate actually uses.
const infrastructureMocks = vi.hoisted(() => ({
    businessMetrics: { loginChallenge: vi.fn() },
    log: { warn: vi.fn(), info: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));

vi.mock("@backend-infrastructure", () => infrastructureMocks);

import { isFreshLoginChallenge } from "./loginChallenge";

const NOW = new Date("2026-05-20T14:37:12.345Z");
const HOUR = 60 * 60 * 1000;

const UNPREFIXED_CHALLENGE =
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";

const CONSENT_CHALLENGE = buildMergeConsentChallenge({
    winner: "0x1234567890AbcdEF1234567890aBcdef12345678",
    loserAuthenticatorId: "credential-id",
    hourSlot: "2026-05-20T14",
});

function atOffset(hours: number): Date {
    return new Date(NOW.getTime() + hours * HOUR);
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    infrastructureMocks.businessMetrics.loginChallenge.mockClear();
    infrastructureMocks.log.warn.mockClear();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("isFreshLoginChallenge - /login (hex)", () => {
    const check = (challenge: Hex) =>
        isFreshLoginChallenge({ challenge, route: "login" });

    it.each([-1, 0, 1])("accepts the hour slot at offset %i", (offset) => {
        expect(check(buildCurrentLoginChallengeHex(atOffset(offset)))).toBe(
            true
        );
    });

    it.each([-3, 3])("rejects the hour slot at offset %i", (offset) => {
        expect(check(buildCurrentLoginChallengeHex(atOffset(offset)))).toBe(
            false
        );
    });

    it("accepts mixed-case hex of the current slot", () => {
        const hex = buildCurrentLoginChallengeHex(NOW);
        expect(check(hex.toUpperCase() as Hex)).toBe(true);
    });

    it("rejects a challenge without the login prefix", () => {
        expect(check(UNPREFIXED_CHALLENGE)).toBe(false);
        expect(check(stringToHex(CONSENT_CHALLENGE))).toBe(false);
    });

    it("counts a fresh challenge as fresh", () => {
        check(buildCurrentLoginChallengeHex(NOW));
        expect(
            infrastructureMocks.businessMetrics.loginChallenge
        ).toHaveBeenCalledWith("login", "fresh");
    });

    it("counts and logs a stale challenge", () => {
        check(buildCurrentLoginChallengeHex(atOffset(-3)));
        expect(
            infrastructureMocks.businessMetrics.loginChallenge
        ).toHaveBeenCalledWith("login", "stale");
        expect(infrastructureMocks.log.warn).toHaveBeenCalled();
    });
});

describe("isFreshLoginChallenge - /ecdsaLogin (raw string)", () => {
    const check = (challenge: string) =>
        isFreshLoginChallenge({ challenge, route: "ecdsaLogin" });

    it.each([-1, 0, 1])("accepts the hour slot at offset %i", (offset) => {
        expect(check(buildCurrentLoginChallenge(atOffset(offset)))).toBe(true);
    });

    it("rejects a challenge three hours old", () => {
        expect(check(buildCurrentLoginChallenge(atOffset(-3)))).toBe(false);
    });

    it("rejects a challenge without the login prefix", () => {
        expect(check(UNPREFIXED_CHALLENGE)).toBe(false);
        expect(check(CONSENT_CHALLENGE)).toBe(false);
    });

    it("does not accept the hex form on the raw-string route", () => {
        expect(check(buildCurrentLoginChallengeHex(NOW))).toBe(false);
    });
});
