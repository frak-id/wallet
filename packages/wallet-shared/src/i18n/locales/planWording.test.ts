import { describe, expect, it } from "vitest";
import en from "./en/translation.json";
import fr from "./fr/translation.json";

const cancellationWording =
    /cancel|unsubscri|stopped|quit|friend|annul|résili|désabonn|ami/i;
const referrerFacingSteps = [
    "upcoming",
    "upcomingAmount",
    "upcomingDuration_one",
    "upcomingDuration_other",
    "upcomingLater",
    "expired",
] as const;

describe.each([
    ["en", en],
    ["fr", fr],
])("%s subscription plan wording", (_lang, translation) => {
    it.each(referrerFacingSteps)(
        "says nothing of a cancellation on the %s step",
        (step) => {
            expect(translation.reward.plan.step[step]).not.toMatch(
                cancellationWording
            );
        }
    );

    it.each([
        "upcomingReferee",
        "upcomingAmountReferee",
        "upcomingLaterReferee",
    ] as const)(
        "says nothing of a cancellation on the referee's %s step",
        (step) => {
            expect(translation.reward.plan.step[step]).not.toMatch(
                cancellationWording
            );
        }
    );
});

describe.each([
    ["en", en],
    ["fr", fr],
])("%s subscription plan notice", (_lang, translation) => {
    it("says nothing of a cancellation in the stop notice", () => {
        expect(translation.reward.plan.stopsWithSubscription).not.toMatch(
            cancellationWording
        );
    });
});

describe("en subscription plan wording", () => {
    it("ties an upcoming step to the next renewal", () => {
        expect(en.reward.plan.step.upcoming).toBe(
            "Unlocks at the next renewal"
        );
    });
});

describe("subscription plan later-step wording", () => {
    it.each([
        ["en", en],
        ["fr", fr],
    ])(
        "names the payment instead of the next renewal in %s",
        (_l, translation) => {
            expect(translation.reward.plan.step.upcomingLater).toContain(
                "{{step}}"
            );
            expect(translation.reward.plan.step.upcomingLater).not.toBe(
                translation.reward.plan.step.upcoming
            );
        }
    );
});

describe("subscription plan duration wording", () => {
    it.each([
        ["en", en, "Unlocks after 1 day of subscription"],
        ["fr", fr, "Se débloque après 1 jour d'abonnement"],
    ])("reads a singular day in %s", (_lang, translation, expected) => {
        expect(
            translation.reward.plan.step.upcomingDuration_one.replace(
                "{{count}}",
                "1"
            )
        ).toBe(expected);
    });
});
