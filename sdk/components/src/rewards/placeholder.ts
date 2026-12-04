import {
    applyRewardPlaceholder,
    rewardPrefixBefore,
} from "@frak-labs/core-sdk/rewards";
import { splitRewardPrefix } from "@/i18n/rewardWording";

/**
 * {@link applyRewardPlaceholder}, except a `{REWARD}` the merchant template
 * already prefixes with "up to" / "from" takes the bare figure, and that
 * prefix is swapped for the reward's own when the two differ.
 */
export function fillRewardPlaceholder(
    text: string,
    reward: string | undefined
): string {
    if (!reward) return applyRewardPlaceholder(text, reward);
    const worded = splitRewardPrefix(reward);
    const segments = text.split("{REWARD}");
    return segments
        .map((segment, index) => {
            if (index === segments.length - 1) return segment;
            const written = rewardPrefixBefore(segment);
            if (!written) return `${segment}${reward}`;
            if (!worded.kind || written.kind === worded.kind) {
                return `${segment}${worded.figure}`;
            }
            return `${segment.slice(0, written.start)}${worded.prefix}${segment.slice(written.end)}${worded.figure}`;
        })
        .join("");
}
