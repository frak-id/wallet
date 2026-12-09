import { Inline } from "@frak-labs/design-system/components/Inline";
import {
    RadioGroup,
    RadioGroupItem,
} from "@frak-labs/design-system/components/RadioGroup";
import { Text } from "@frak-labs/design-system/components/Text";
import { type ComponentProps, useId } from "react";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const frequencies = ["Daily", "Weekly", "Monthly"];

function Radios({
    size,
    labels = frequencies,
    ...group
}: ComponentProps<typeof RadioGroup> & {
    size?: "m" | "l";
    labels?: string[];
}) {
    const prefix = useId();
    return (
        <RadioGroup aria-label="Frequency" {...group}>
            {labels.map((label) => (
                <Inline key={label} space="xs" alignY="center">
                    <RadioGroupItem
                        id={`${prefix}-${label}`}
                        value={label}
                        size={size}
                    />
                    <label htmlFor={`${prefix}-${label}`}>
                        <Text as="span">{label}</Text>
                    </label>
                </Inline>
            ))}
        </RadioGroup>
    );
}

const meta = preview.meta({
    title: "Controls/RadioGroup",
    component: RadioGroup,
    subcomponents: { RadioGroupItem },
    render: (args) => <Radios {...args} />,
});

export const NoneSelected = meta.story();

export const Selected = meta.story({ args: { defaultValue: "Weekly" } });

export const Disabled = meta.story({
    args: { defaultValue: "Daily", disabled: true },
});

export const Large = meta.story({
    args: { defaultValue: "Monthly" },
    render: (args) => <Radios {...args} size="l" />,
});

export const LongUnbreakableText = meta.story({
    args: { defaultValue: "Other" },
    render: (args) => (
        <Radios {...args} labels={[fixtures.unbreakableEmail, "Other"]} />
    ),
});

export const LongSentence = meta.story({
    render: (args) => (
        <Radios {...args} labels={[fixtures.longSentence, "Other"]} />
    ),
});

export const SingleOption = meta.story({
    render: (args) => <Radios {...args} labels={["Only"]} />,
});
