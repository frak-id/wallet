import { TimeInput } from "@frak-labs/design-system/components/TimeInput";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/TimeInput",
    component: TimeInput,
    args: { "aria-label": "Time", defaultValue: "09:30" },
});

export const Default = meta.story({ args: { variant: "default" } });

export const Bare = meta.story({ args: { variant: "bare" } });

export const Soft = meta.story({ args: { variant: "soft" } });

export const Empty = meta.story({ args: { defaultValue: undefined } });

export const Invalid = meta.story({
    args: { defaultValue: "25:00", error: true },
});

export const Disabled = meta.story({
    args: { defaultValue: "18:45", disabled: true },
});

export const WithLabelAndHint = meta.story({
    args: {
        label: "Send at",
        hint: "Your local time",
        defaultValue: "08:00",
        "aria-label": undefined,
    },
});

export const LongLabelUnbreakableHint = meta.story({
    args: {
        label: fixtures.longSentence,
        hint: fixtures.unbreakableEmail,
        defaultValue: undefined,
        "aria-label": undefined,
    },
});

export const SingleCharacterLabel = meta.story({
    args: {
        label: fixtures.singleChar,
        defaultValue: undefined,
        "aria-label": undefined,
    },
});

export const NonLatinAndEmojiLabel = meta.story({
    args: {
        label: fixtures.nonLatin,
        hint: fixtures.nonLatin,
        defaultValue: undefined,
        "aria-label": undefined,
    },
});
