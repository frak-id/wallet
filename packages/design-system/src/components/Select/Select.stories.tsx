import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@frak-labs/design-system/components/Select";
import type { ComponentProps } from "react";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

function Pick({
    defaultValue = "one",
    ...trigger
}: ComponentProps<typeof SelectTrigger> & { defaultValue?: string }) {
    return (
        <Select defaultValue={defaultValue}>
            <SelectTrigger aria-label="Choose" {...trigger}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="one">One</SelectItem>
                <SelectItem value="two">Two</SelectItem>
            </SelectContent>
        </Select>
    );
}

const meta = preview.meta({
    title: "Controls/Select",
    component: Select,
    subcomponents: { SelectTrigger, SelectContent, SelectItem, SelectValue },
});

export const Default = meta.story({ render: () => <Pick /> });

export const BareElevated = meta.story({
    render: () => <Pick variant="bare" />,
});

export const BareMuted = meta.story({
    render: () => <Pick variant="bare" tone="muted" />,
});

export const MediumLength = meta.story({
    render: () => <Pick length="medium" />,
    parameters: { layout: "padded" },
});

export const BigLength = meta.story({
    render: () => <Pick length="big" />,
    parameters: { layout: "padded" },
});

export const Placeholder = meta.story({
    render: () => (
        <Select>
            <SelectTrigger aria-label="Choose">
                <SelectValue placeholder="Choose one" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="one">One</SelectItem>
            </SelectContent>
        </Select>
    ),
});

export const Disabled = meta.story({
    render: () => (
        <Select defaultValue="one" disabled>
            <SelectTrigger aria-label="Choose">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="one">One</SelectItem>
            </SelectContent>
        </Select>
    ),
});

export const LongSelectedValue = meta.story({
    render: () => (
        <Select defaultValue="long">
            <SelectTrigger aria-label="Choose" length="big">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="long">
                    {fixtures.unbreakableEmail}
                </SelectItem>
            </SelectContent>
        </Select>
    ),
});

export const NonLatinAndEmojiSelectedValue = meta.story({
    render: () => (
        <Select defaultValue="long">
            <SelectTrigger aria-label="Choose" length="big">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="long">{fixtures.nonLatin}</SelectItem>
            </SelectContent>
        </Select>
    ),
});
