import { Badge } from "@frak-labs/design-system/components/Badge";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/Badge",
    component: Badge,
    args: { children: "Badge" },
});

export const Neutral = meta.story({ args: { variant: "neutral" } });

export const Success = meta.story({ args: { variant: "success" } });

export const Warning = meta.story({ args: { variant: "warning" } });

export const Danger = meta.story({ args: { variant: "error" } });

export const Info = meta.story({ args: { variant: "info" } });

export const Disabled = meta.story({ args: { variant: "disabled" } });

export const SmallSuccess = meta.story({
    args: { variant: "success", size: "small" },
});

export const SmallWarning = meta.story({
    args: { variant: "warning", size: "small" },
});

export const SmallError = meta.story({
    args: { variant: "error", size: "small" },
});

export const SmallInfo = meta.story({
    args: { variant: "info", size: "small" },
});

export const SmallNeutral = meta.story({
    args: { variant: "neutral", size: "small" },
});

export const SmallDisabled = meta.story({
    args: { variant: "disabled", size: "small" },
});

export const LongUnbreakable = meta.story({
    args: { children: fixtures.unbreakableEmail },
});

export const LongSentence = meta.story({
    args: { children: fixtures.longSentence },
});

export const SingleCharacter = meta.story({
    args: { children: fixtures.singleChar },
});

export const HugeNumber = meta.story({
    args: { children: fixtures.hugeNumber },
});

export const NonLatinAndEmoji = meta.story({
    args: { children: fixtures.nonLatin },
});

export const Empty = meta.story({ args: { children: fixtures.empty } });
