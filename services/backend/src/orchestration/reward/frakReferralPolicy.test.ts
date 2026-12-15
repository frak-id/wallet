import type { Address } from "viem";
import { describe, expect, it, vi } from "vitest";
import type { CalculatedReward } from "../../domain/campaign";
import {
    createFrakShareFilter,
    payFrakShareAsWelcomeBonus,
} from "./frakReferralPolicy";

const FRAK = "frak-group";
const USER = "user-group";
const FRIEND = "friend-group";
const TOKEN = "0x0000000000000000000000000000000000000001" as Address;

const reward = (over: Partial<CalculatedReward> = {}): CalculatedReward => ({
    recipient: "referrer",
    recipientIdentityGroupId: FRAK,
    type: "token",
    amount: 5,
    token: TOKEN,
    campaignRuleId: "campaign-a",
    ...over,
});

const refereeReward = reward({
    recipient: "referee",
    recipientIdentityGroupId: USER,
});

const filter = (rewards: CalculatedReward[], bonusPayable = true) =>
    createFrakShareFilter({
        frakIdentityGroupId: FRAK,
        isBonusPayable: async () => bonusPayable,
    })(rewards);

describe("createFrakShareFilter", () => {
    it("keeps Frak's direct referrer share when the bonus is payable", async () => {
        const frakShare = reward();

        expect(await filter([refereeReward, frakShare])).toEqual([
            refereeReward,
            frakShare,
        ]);
    });

    it("drops Frak's share when the bonus is not payable", async () => {
        expect(await filter([refereeReward, reward()], false)).toEqual([
            refereeReward,
        ]);
    });

    it("drops Frak deeper in someone else's chain and keeps the chain", async () => {
        const friendShare = reward({
            recipientIdentityGroupId: FRIEND,
            chainDepth: 1,
        });
        const frakShare = reward({ chainDepth: 2, amount: 1 });

        expect(await filter([friendShare, frakShare], false)).toEqual([
            friendShare,
        ]);
        expect(await filter([friendShare, frakShare])).toEqual([friendShare]);
    });

    it("treats a chained depth-1 share like a direct one", async () => {
        const frakShare = reward({ chainDepth: 1 });

        expect(await filter([frakShare])).toEqual([frakShare]);
    });

    it("asks once, on the first direct share across the campaigns of one interaction", async () => {
        const isBonusPayable = vi.fn(async () => true);
        const applyFilter = createFrakShareFilter({
            frakIdentityGroupId: FRAK,
            isBonusPayable,
        });
        const first = reward({ campaignRuleId: "campaign-a", amount: 5 });
        const second = reward({ campaignRuleId: "campaign-b", amount: 3 });

        expect(await applyFilter([refereeReward])).toEqual([refereeReward]);
        expect(isBonusPayable).not.toHaveBeenCalled();
        expect(await applyFilter([first])).toEqual([first]);
        expect(await applyFilter([second])).toEqual([]);
        expect(isBonusPayable).toHaveBeenCalledTimes(1);
    });
});

describe("payFrakShareAsWelcomeBonus", () => {
    it("pays Frak's share to the user and leaves other rewards untouched", () => {
        const frakShare = reward();

        expect(
            payFrakShareAsWelcomeBonus([refereeReward, frakShare], FRAK, USER)
        ).toEqual([
            refereeReward,
            {
                ...frakShare,
                recipient: "welcome_bonus",
                recipientIdentityGroupId: USER,
            },
        ]);
    });
});
