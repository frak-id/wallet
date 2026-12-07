import { describe, expect, it } from "vitest";
import {
    isSubscriptionCampaign,
    type ListedReward,
    rewardLine,
} from "./campaignRewards";

const t = (key: string, options?: Record<string, unknown>) =>
    options ? `${key} ${JSON.stringify(options)}` : key;

const fixed = (
    recipient: "referrer" | "referee",
    amount: number,
    cycles?: { from: number; to: number }
): ListedReward => ({
    recipient,
    amountType: "fixed",
    amount,
    ...(cycles ? { cycles } : {}),
});

describe("rewardLine", () => {
    it("prints a one-shot reward without steps", () => {
        expect(
            rewardLine(fixed("referrer", 5), { t, currency: "eur" })
        ).toMatch(/^status\.campaign\.referrer: .*5/);
    });

    it("says which plan rewards a ranged reward pays", () => {
        const line = rewardLine(fixed("referrer", 5, { from: 2, to: 5 }), {
            t,
            currency: "eur",
        });

        expect(line).toContain('(status.campaign.steps {"from":2,"to":5})');
    });

    it("names a single reward on its own", () => {
        const line = rewardLine(fixed("referee", 4, { from: 1, to: 1 }), {
            t,
            currency: "eur",
        });

        expect(line).toContain('(status.campaign.step {"from":1})');
    });

    it("keeps a percentage as a percentage", () => {
        const reward: ListedReward = {
            recipient: "referee",
            amountType: "percentage",
            percent: 10,
            cycles: { from: 1, to: 3 },
        };

        expect(rewardLine(reward, { t, currency: "eur" })).toContain(": 10%");
    });
});

describe("isSubscriptionCampaign", () => {
    it("recognises a campaign that pays plan steps", () => {
        expect(
            isSubscriptionCampaign([
                fixed("referrer", 5),
                fixed("referrer", 3, { from: 2, to: 4 }),
            ])
        ).toBe(true);
    });

    it("leaves a one-shot campaign alone", () => {
        expect(isSubscriptionCampaign([fixed("referrer", 5)])).toBe(false);
    });
});
