import {
    type BestReward,
    type RewardPrefixKind,
    rewardPrefixBefore,
} from "@frak-labs/core-sdk/rewards";

const REWARD_VARIABLE = /\{\{\s*estimatedReward\s*\}\}/g;

/** The words a plan's figure is worded with ("up to", "from"), in the page's language. */
export type RewardPrefix = { kind: RewardPrefixKind; words: string };

/** A figure plus the prefix words it carries, absent for a bare figure. */
export type EstimatedRewardWording = {
    phrase: string;
    prefix?: RewardPrefix;
};

type RewardWordingT = (
    key:
        | "sdk.sharingPage.card.upToAmount"
        | "sdk.sharingPage.card.upToPercentAmount"
        | "sdk.sharingPage.card.fromAmount",
    options: { reward: string }
) => string;

/**
 * The reward figure worded as its plan wants it: "up to …" for a ceiling,
 * "from …" for a floor, the bare figure for anything else. A ceiling that is
 * a percentage (a plan of uncapped percent steps) also says "of each payment",
 * so it is not read as a share of the whole subscription.
 */
export function wordEstimatedReward(
    t: RewardWordingT,
    best: Pick<BestReward, "upTo" | "from" | "parts">,
    formatted: string
): EstimatedRewardWording {
    const kind: RewardPrefixKind | undefined = best.upTo
        ? "upTo"
        : best.from
          ? "from"
          : undefined;
    if (!kind) return { phrase: formatted };
    const key =
        kind === "upTo"
            ? "sdk.sharingPage.card.upToAmount"
            : "sdk.sharingPage.card.fromAmount";
    const phraseKey =
        kind === "upTo" && best.parts?.unit === "%"
            ? "sdk.sharingPage.card.upToPercentAmount"
            : key;
    return {
        phrase: t(phraseKey, { reward: formatted }),
        prefix: { kind, words: t(key, { reward: "" }).trim() },
    };
}

/**
 * Routes a merchant text's `{{ estimatedReward }}` to `estimatedRewardPhrase`,
 * the figure worded as its plan wants it, unless the text already says "up to".
 */
export function wordRewardPlaceholders(text: string): string {
    return text.replace(REWARD_VARIABLE, (match, offset: number) =>
        rewardPrefixBefore(text.slice(0, offset))
            ? match
            : "{{ estimatedRewardPhrase }}"
    );
}

/** The prefix words, capitalised when the text they replace opened a sentence. */
function matchCase(words: string, replaced: string): string {
    return /^\p{Lu}/u.test(replaced)
        ? `${words.charAt(0).toUpperCase()}${words.slice(1)}`
        : words;
}

/**
 * Swaps an "up to" / "from" a rendered text wrote right before `figure` for the
 * reward's own, so a floor never reads "up to" and a ceiling never "from".
 */
export function swapRewardPrefix(
    text: string,
    figure: string,
    prefix: RewardPrefix | undefined
): string {
    if (!prefix || !figure) return text;
    let output = "";
    let cursor = 0;
    for (
        let at = text.indexOf(figure);
        at !== -1;
        at = text.indexOf(figure, at + figure.length)
    ) {
        const written = rewardPrefixBefore(text.slice(0, at));
        if (
            !written ||
            written.kind === prefix.kind ||
            written.start < cursor
        ) {
            continue;
        }
        const replaced = text.slice(written.start, written.end);
        output += `${text.slice(cursor, written.start)}${matchCase(prefix.words, replaced)}`;
        cursor = written.end;
    }
    return output + text.slice(cursor);
}
