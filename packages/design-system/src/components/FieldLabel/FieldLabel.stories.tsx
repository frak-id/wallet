import { FieldLabel } from "@frak-labs/design-system/components/FieldLabel";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Input } from "@frak-labs/design-system/components/Input";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/FieldLabel",
    component: FieldLabel,
});

export const LabelAndHint = meta.story({
    args: {
        label: "IBAN",
        hint: "We never share it.",
        htmlFor: "field-label-iban",
        children: <Input id="field-label-iban" />,
    },
});

export const LabelOnly = meta.story({
    args: {
        label: "Name",
        htmlFor: "field-label-name",
        children: <Input id="field-label-name" />,
    },
});

export const HintOnly = meta.story({
    args: {
        hint: "Optional",
        htmlFor: "field-label-hint",
        children: <Input id="field-label-hint" aria-label="Nickname" />,
    },
});

export const LongUnbreakableText = meta.story({
    args: {
        label: fixtures.unbreakableEmail,
        hint: fixtures.unbreakableEmail,
        htmlFor: "field-label-worst-email",
        children: <Input id="field-label-worst-email" />,
    },
});

export const LongSentence = meta.story({
    args: {
        label: fixtures.longSentence,
        hint: fixtures.longSentence,
        htmlFor: "field-label-worst-sentence",
        children: <Input id="field-label-worst-sentence" />,
    },
});

export const ReservedLabelLines = meta.story({
    render: () => (
        <Inline space="s" alignY="bottom">
            <FieldLabel
                label="Short"
                reserveLabelLines={2}
                htmlFor="field-label-short"
            >
                <Input id="field-label-short" length="small" />
            </FieldLabel>
            <FieldLabel
                label="A label long enough to wrap"
                reserveLabelLines={2}
                htmlFor="field-label-long"
            >
                <Input id="field-label-long" length="small" />
            </FieldLabel>
        </Inline>
    ),
});
