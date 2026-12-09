import { FieldError } from "@frak-labs/design-system/components/FieldError";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/FieldError",
    component: FieldError,
});

export const Status = meta.story({
    args: { children: "Enter a valid IBAN." },
});

export const Alert = meta.story({
    args: { role: "alert", children: "This code has expired." },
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

export const NonLatinAndEmoji = meta.story({
    args: { children: fixtures.nonLatin },
});
