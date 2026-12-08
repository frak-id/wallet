import { Button } from "@frak-labs/design-system/components/Button";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@frak-labs/design-system/components/Sheet";
import type { ComponentProps } from "react";
import { fixtures, longText } from "#.storybook/fixtures";
import { openOverlay } from "#.storybook/openOverlay";
import preview from "#.storybook/preview";

function Example({
    title = "Campaign details",
    body = "Edit the budget and the dates.",
    ...props
}: {
    title?: string;
    body?: string;
} & Pick<ComponentProps<typeof SheetContent>, "side" | "size">) {
    return (
        <Sheet>
            <SheetTrigger asChild>
                <Button width="auto">Open sheet</Button>
            </SheetTrigger>
            <SheetContent {...props}>
                <SheetHeader>
                    <SheetTitle>{title}</SheetTitle>
                    <SheetDescription>{body}</SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <Button>Save</Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}

const meta = preview.meta({
    title: "Overlays/Sheet",
    component: Sheet,
    subcomponents: {
        SheetContent,
        SheetTrigger,
        SheetHeader,
        SheetTitle,
        SheetDescription,
        SheetFooter,
    },
    play: openOverlay,
});

export const SideRight = meta.story({ render: () => <Example side="right" /> });

export const SideLeft = meta.story({ render: () => <Example side="left" /> });

export const SideTop = meta.story({ render: () => <Example side="top" /> });

export const SideBottom = meta.story({
    render: () => <Example side="bottom" />,
});

export const SizeWide = meta.story({ render: () => <Example size="wide" /> });

export const LongUnbreakable = meta.story({
    render: () => (
        <Example
            title={fixtures.unbreakableEmail}
            body={fixtures.unbreakableEmail}
        />
    ),
});

export const LongContent = meta.story({
    render: () => <Example title={fixtures.longSentence} body={longText(30)} />,
});
