import { Input } from "@frak-labs/design-system/components/Input";
import { InfoIcon } from "@frak-labs/design-system/icons";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/Input",
    component: Input,
    args: { "aria-label": "Input", placeholder: "Type here" },
});

export const Default = meta.story({ args: { variant: "default" } });

export const Bare = meta.story({ args: { variant: "bare" } });

export const BareMuted = meta.story({
    args: { variant: "bare", tone: "muted" },
});

export const Soft = meta.story({ args: { variant: "soft" } });

export const WithLabelAndHint = meta.story({
    args: { label: "Email", hint: "We never share it" },
});

export const WithSections = meta.story({
    args: {
        leftSection: <InfoIcon width={20} height={20} />,
        rightSection: <InfoIcon width={20} height={20} />,
    },
});

export const Invalid = meta.story({
    args: { defaultValue: "invalid", error: true },
});

export const InvalidBare = meta.story({
    args: { variant: "bare", defaultValue: "invalid", error: true },
});

export const InvalidSoft = meta.story({
    args: { variant: "soft", defaultValue: "invalid", error: true },
});

export const Disabled = meta.story({
    args: { defaultValue: "disabled", disabled: true },
});

export const DisabledBare = meta.story({
    args: { variant: "bare", defaultValue: "disabled", disabled: true },
});

export const DisabledSoft = meta.story({
    args: { variant: "soft", defaultValue: "disabled", disabled: true },
});

export const Small = meta.story({ args: { length: "small" } });

export const Medium = meta.story({
    args: { length: "medium" },
    parameters: { layout: "padded" },
});

export const Big = meta.story({
    args: { length: "big" },
    parameters: { layout: "padded" },
});

export const LongValue = meta.story({
    args: { defaultValue: fixtures.unbreakableEmail },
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
