import { customized as enCustomized } from "@frak-labs/wallet-shared/i18n/locales/en/listener";
import { customized as frCustomized } from "@frak-labs/wallet-shared/i18n/locales/fr/listener";
import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import { rewardI18nContext } from "./rewardI18nContext";

describe("rewardI18nContext", () => {
    it("selects the plan variant of the reward context for a plan", () => {
        expect(rewardI18nContext("reward", true)).toBe("rewardPlan");
    });

    it("keeps the reward context for a one-shot reward", () => {
        expect(rewardI18nContext("reward", false)).toBe("reward");
    });

    it("leaves any other context alone, plan or not", () => {
        expect(rewardI18nContext(undefined, true)).toBeUndefined();
        expect(rewardI18nContext("sharing", true)).toBe("sharing");
    });
});

describe("modal descriptions under the plan context", () => {
    async function frenchT() {
        const i18n = createInstance();
        await i18n.init({
            lng: "fr",
            defaultNS: "customized",
            resources: { fr: { customized: frCustomized } },
            interpolation: { escapeValue: false },
        });
        return i18n.t.bind(i18n);
    }

    const variables = {
        productName: "Shop",
        estimatedRewardPhrase: "à partir de 10 €",
    };

    it.each([
        "sdk.modal.final.description",
        "sdk.modal.login.description",
    ] as const)("%s words a plan without a purchase promise", async (key) => {
        const t = await frenchT();
        const plan = t(key, { ...variables, context: "rewardPlan" });
        expect(plan).toContain("à partir de 10 €");
        expect(plan).toContain("au fil de l'abonnement");
        expect(plan).not.toContain("Pour tout achat");
        expect(plan).not.toContain("directement");
    });

    it.each([
        "sdk.modal.final.description",
        "sdk.modal.login.description",
    ] as const)("%s words a plan in English", async (key) => {
        const i18n = createInstance();
        await i18n.init({
            lng: "en",
            defaultNS: "customized",
            resources: { en: { customized: enCustomized } },
            interpolation: { escapeValue: false },
        });
        const plan = i18n.t(key, {
            productName: "Shop",
            estimatedRewardPhrase: "from €10",
            context: "rewardPlan",
        });
        expect(plan).toContain("from €10");
        expect(plan).toContain("as your subscription continues");
        expect(plan).not.toContain("clicks, registrations or purchases");
    });

    it("keeps the one-shot wording for the reward context", async () => {
        const t = await frenchT();
        expect(
            t("sdk.modal.login.description", {
                ...variables,
                context: "reward",
            })
        ).toContain("Pour tout achat");
    });

    it("ships the plan descriptions in both languages", () => {
        for (const { sdk } of [enCustomized, frCustomized]) {
            expect(sdk.modal.final.description_rewardPlan).toEqual(
                expect.any(String)
            );
            expect(sdk.modal.login.description_rewardPlan).toEqual(
                expect.any(String)
            );
        }
    });
});
