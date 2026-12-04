import type { Language } from "@frak-labs/core-sdk";
import type { BestReward, RewardPrefixKind } from "@frak-labs/core-sdk/rewards";

/** Wording around a plan's reward figure; each carries `{REWARD}`. */
export type RewardWordingCopy = Record<RewardPrefixKind, string>;

export const rewardWordingCopy: Record<Language, RewardWordingCopy> = {
    en: {
        upTo: "up to {REWARD}",
        from: "from {REWARD}",
    },
    fr: {
        upTo: "jusqu’à {REWARD}",
        from: "à partir de {REWARD}",
    },
};

const PREFIX_KINDS: RewardPrefixKind[] = ["upTo", "from"];

const WORDED_PREFIXES = Object.values(rewardWordingCopy).flatMap((wording) =>
    PREFIX_KINDS.map((kind) => ({
        kind,
        words: wording[kind].split("{REWARD}")[0] ?? "",
    }))
);

export function wordReward(
    best: Pick<BestReward, "formatted" | "upTo" | "from">,
    wording: RewardWordingCopy
): string {
    const template = best.upTo
        ? wording.upTo
        : best.from
          ? wording.from
          : undefined;
    return template
        ? template.replaceAll("{REWARD}", () => best.formatted)
        : best.formatted;
}

/** Splits a worded reward into its "up to" / "from" prefix (empty when absent) and the bare figure. */
export function splitRewardPrefix(reward: string): {
    kind?: RewardPrefixKind;
    prefix: string;
    figure: string;
} {
    const worded = WORDED_PREFIXES.find(({ words }) =>
        reward.startsWith(words)
    );
    return worded
        ? {
              kind: worded.kind,
              prefix: worded.words.trim(),
              figure: reward.slice(worded.words.length),
          }
        : { prefix: "", figure: reward };
}
