import { TextArea } from "@frak-labs/design-system/components/TextArea";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/TextArea",
    component: TextArea,
    args: { "aria-label": "Message", placeholder: "Write something" },
});

export const Default = meta.story();

export const Small = meta.story({ args: { length: "small" } });

export const Medium = meta.story({
    args: { length: "medium" },
    parameters: { layout: "padded" },
});

export const Big = meta.story({
    args: { length: "big" },
    parameters: { layout: "padded" },
});

export const Invalid = meta.story({
    args: { defaultValue: "invalid", error: true },
});

export const Disabled = meta.story({
    args: { defaultValue: "disabled", disabled: true },
});

export const ResizeNone = meta.story({
    args: { defaultValue: "Fixed size", resize: "none" },
});

export const WithLabelAndHint = meta.story({
    args: {
        label: "Message",
        hint: "Shown to your customers",
        "aria-label": undefined,
    },
});

export const LongUnbreakableValue = meta.story({
    args: { defaultValue: fixtures.unbreakableEmail },
});

export const LongValue = meta.story({
    args: { defaultValue: longText(6) },
});

export const LongPlaceholder = meta.story({
    args: { placeholder: fixtures.longSentence },
});

export const NonLatinAndEmojiValue = meta.story({
    args: { defaultValue: fixtures.nonLatin },
});

export const SingleCharacterLabelUnbreakableHint = meta.story({
    args: {
        label: fixtures.singleChar,
        hint: fixtures.unbreakableEmail,
        "aria-label": undefined,
    },
});
