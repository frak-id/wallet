import { Notice } from "@frak-labs/design-system/components/Notice";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/Notice",
    component: Notice,
    args: { children: "Heads up" },
});

export const Info = meta.story({ args: { tone: "info" } });

export const Warning = meta.story({ args: { tone: "warning" } });

export const Danger = meta.story({ args: { tone: "error" } });

export const Success = meta.story({ args: { tone: "success" } });

export const Neutral = meta.story({ args: { tone: "neutral" } });

export const InlineInfo = meta.story({
    args: { tone: "info", display: "inline" },
});

export const InlineWarning = meta.story({
    args: { tone: "warning", display: "inline" },
});

export const InlineError = meta.story({
    args: { tone: "error", display: "inline" },
});

export const InlineSuccess = meta.story({
    args: { tone: "success", display: "inline" },
});

export const InlineNeutral = meta.story({
    args: { tone: "neutral", display: "inline" },
});

export const WithoutIcon = meta.story({
    args: { icon: null, children: "No icon" },
});

export const LongSentence = meta.story({
    args: { tone: "warning", children: fixtures.longSentence },
});

export const LongUnbreakable = meta.story({
    args: { tone: "error", children: fixtures.unbreakableEmail },
});

export const SingleCharacter = meta.story({
    args: { display: "inline", children: fixtures.singleChar },
});

export const NonLatinAndEmoji = meta.story({
    args: { children: fixtures.nonLatin },
});

export const Empty = meta.story({ args: { children: fixtures.empty } });
