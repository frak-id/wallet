import { render, screen } from "@testing-library/react";
import i18next from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import enCustomized from "../../../i18n/locales/en/customized.json";
import frCustomized from "../../../i18n/locales/fr/customized.json";
import type { DefaultTranslationKey } from "../../../types";
import { RewardCard } from "./RewardCard";
import { Steps } from "./Steps";
import type { SharingReward } from "./types";

const cancellationWording =
    /cancel|unsubscri|stopped|quit|lapse|annul|résili|désabonn/i;

beforeAll(async () => {
    await i18next.init({
        lng: "en",
        resources: {
            en: { translation: enCustomized },
            fr: { translation: frCustomized },
        },
        interpolation: { escapeValue: false },
    });
});

/** The controller's injection: the bare figure and the phrase it is worded as. */
function sharingT(
    lng: "en" | "fr",
    {
        prefix,
        reward = "30 €",
    }: { prefix?: "upTo" | "upToPercent" | "from"; reward?: string }
) {
    // Worded per call: i18next is only initialised once the suite runs.
    return (key: DefaultTranslationKey, options?: Record<string, unknown>) =>
        i18next.t(key, {
            lng,
            ...options,
            estimatedReward: reward,
            estimatedRewardPhrase: prefix
                ? i18next.t(
                      `sdk.sharingPage.card.${prefix}Amount` as DefaultTranslationKey,
                      { lng, reward }
                  )
                : reward,
        }) as string;
}

const subscription = { stepBy: "cycle" as const, steps: [{ from: 1, to: 3 }] };
const plan: SharingReward = {
    status: "ready",
    upTo: true,
    breakdown: { plan: subscription },
};
const floorPlan: SharingReward = {
    status: "ready",
    from: true,
    breakdown: { plan: subscription },
};
const oneOff: SharingReward = { status: "ready", payoutType: "fixed" };
const merchant = { name: "Acme" };

describe.each([
    [
        "en",
        "Earn up to 30 €,",
        "spread over the subscription!",
        "on every purchase!",
    ],
    [
        "fr",
        "Gagnez jusqu'à 30 €,",
        "répartis sur la durée de l'abonnement !",
        "à chaque achat réalisé !",
    ],
] as const)("%s sharing card", (lng, planLine1, planLine2, oneOffLine2) => {
    it("words a plan as a ceiling spread over the subscription", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={plan}
                t={sharingT(lng, { prefix: "upTo" })}
            />
        );

        expect(document.body).toHaveTextContent(planLine1);
        expect(document.body).toHaveTextContent(planLine2);
        expect(document.body).not.toHaveTextContent(oneOffLine2);
    });

    it("keeps the one-off wording for a one-off reward", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={oneOff}
                t={sharingT(lng, {})}
            />
        );

        expect(document.body).not.toHaveTextContent(/up to|jusqu/);
        expect(document.body).toHaveTextContent(oneOffLine2);
    });
});

describe.each(["en", "fr"] as const)("%s floor card", (lng) => {
    it("words a floor as from, spread over the subscription", () => {
        render(
            <RewardCard
                merchant={merchant}
                reward={floorPlan}
                t={sharingT(lng, { prefix: "from", reward: "10 €" })}
            />
        );

        expect(document.body).toHaveTextContent(
            lng === "en" ? "Earn from 10 €," : "Gagnez à partir de 10 €,"
        );
        expect(document.body).not.toHaveTextContent(/up to|jusqu/i);
        expect(document.body).toHaveTextContent(
            lng === "en" ? "From" : "À partir de"
        );
    });
});

describe.each(["en", "fr"] as const)("%s plan copy", (lng) => {
    const t = sharingT(lng, { prefix: "upTo" });
    const planKeys = [
        "sdk.sharingPage.reward.tagline",
        "sdk.sharingPage.confirmation.title",
        "sdk.sharingPage.confirmation.cardPopupTitle",
        "sdk.sharingPage.confirmation.cardPopupDescription",
        "sdk.sharingPage.confirmation.cta",
        "sdk.sharingPage.faq.a3",
        "sdk.sharingPage.faq.a6",
    ] as const;

    it.each(planKeys)("words %s as a ceiling that is not yet earned", (key) => {
        const plain = t(key);
        const worded = t(key, { context: "plan" });

        expect(worded).not.toBe(plain);
        expect(worded).not.toMatch(cancellationWording);
    });

    it.each([
        "sdk.sharingPage.confirmation.title",
        "sdk.sharingPage.confirmation.cardPopupDescription",
        "sdk.sharingPage.confirmation.cta",
    ] as const)("says up to on %s", (key) => {
        expect(t(key, { context: "plan" })).toMatch(/up to 30 €|jusqu'à 30 €/);
    });

    it.each([
        "sdk.sharingPage.confirmation.title",
        "sdk.sharingPage.confirmation.cardPopupDescription",
        "sdk.sharingPage.confirmation.cta",
    ] as const)("says from, never up to, on %s for a floor", (key) => {
        const floor = sharingT(lng, { prefix: "from", reward: "10 €" });

        expect(floor(key, { context: "plan" })).toMatch(
            /from 10 €|à partir de 10 €/
        );
        expect(floor(key, { context: "plan" })).not.toMatch(/up to|jusqu/);
    });

    it("keeps the minimum purchase and the product scope in the plan steps", () => {
        render(
            <Steps
                reward={{
                    ...plan,
                    isProductScoped: true,
                    minPurchaseAmount: "25 €",
                }}
                t={t}
            />
        );

        expect(document.body).toHaveTextContent("25 €");
    });

    it("never claims a plan's money is already in the wallet", () => {
        expect(
            t("sdk.sharingPage.confirmation.cardPopupTitle", {
                context: "plan",
            })
        ).not.toContain("30 €");
    });

    it("explains the plan in the steps instead of promising every purchase", () => {
        render(<Steps reward={plan} t={t} />);

        expect(
            screen.queryByText(/every purchase|chaque achat/i)
        ).not.toBeInTheDocument();
        expect(
            screen.getByText(
                lng === "en"
                    ? "Earn as the subscription continues."
                    : "Gagnez au fil de l'abonnement."
            )
        ).toBeInTheDocument();
    });
});

describe.each([
    ["en", "Earn up to 20 % of each payment,", "of each payment"],
    ["fr", "Gagnez jusqu'à 20 % de chaque paiement,", "de chaque paiement"],
] as const)("%s percent plan", (lng, tagline1, ofEachPayment) => {
    const t = sharingT(lng, { prefix: "upToPercent", reward: "20 %" });
    const percentPlan: SharingReward = {
        status: "ready",
        upTo: true,
        breakdown: { plan: subscription },
        parts: { integer: "20", unit: "%", unitPosition: "suffix" },
    };

    it("says the figure is a share of each payment on the card", () => {
        render(<RewardCard merchant={merchant} reward={percentPlan} t={t} />);

        expect(document.body).toHaveTextContent(tagline1);
    });

    it.each([
        "sdk.sharingPage.confirmation.title",
        "sdk.sharingPage.confirmation.cardPopupDescription",
        "sdk.sharingPage.confirmation.cta",
    ] as const)("says of each payment on %s", (key) => {
        expect(t(key, { context: "plan" })).toContain(ofEachPayment);
    });
});

describe("en plan call to action", () => {
    it("reads as a reward, not as collecting from someone", () => {
        const floor = sharingT("en", { prefix: "from", reward: "10 €" });

        expect(
            floor("sdk.sharingPage.confirmation.cta", { context: "plan" })
        ).toBe("Collect my rewards: from 10 €");
    });
});
