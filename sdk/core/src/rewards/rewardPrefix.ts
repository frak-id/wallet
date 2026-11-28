export type RewardPrefixKind = "upTo" | "from";

export type RewardPrefixMatch = {
    kind: RewardPrefixKind;
    /** Span of the prefix words in the text, trailing spaces and markdown excluded. */
    start: number;
    end: number;
};

// Safari 15.4 has no lookbehind: the leading boundary is consumed instead.
const PREFIX_BEFORE =
    /(^|[^\p{L}\p{N}])(up\s+to|from|jusqu['’]\s*[àa]|à\s+partir\s+de)[\s*_]*$/iu;

/**
 * The "up to" / "from" a text already writes right before a reward placeholder,
 * given the text preceding it; tolerates markdown `*` and `_` after the words.
 */
export function rewardPrefixBefore(
    before: string
): RewardPrefixMatch | undefined {
    const match = PREFIX_BEFORE.exec(before);
    const words = match?.[2];
    if (!match || !words) return undefined;
    const start = match.index + (match[1]?.length ?? 0);
    return {
        kind: /^(?:up|jusqu)/i.test(words) ? "upTo" : "from",
        start,
        end: start + words.length,
    };
}
