import { Button } from "@frak-labs/design-system/components/Button";
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from "@frak-labs/design-system/components/Dialog";
import { Stack } from "@frak-labs/design-system/components/Stack";
import type { ComponentProps } from "react";
import { fixtures, longText } from "#.storybook/fixtures";
import { openOverlay } from "#.storybook/openOverlay";
import preview from "#.storybook/preview";

function Example({
    title,
    body,
    layer,
}: {
    title: string;
    body: string;
    layer?: ComponentProps<typeof DialogContent>["layer"];
}) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button width="auto">Open dialog</Button>
            </DialogTrigger>
            <DialogContent layer={layer}>
                <Stack space="m">
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{body}</DialogDescription>
                    <Stack space="xs">
                        <Button>Confirm</Button>
                        <DialogClose asChild>
                            <Button variant="secondary">Cancel</Button>
                        </DialogClose>
                    </Stack>
                </Stack>
            </DialogContent>
        </Dialog>
    );
}

const meta = preview.meta({
    title: "Overlays/Dialog",
    component: Dialog,
    subcomponents: {
        DialogTrigger,
        DialogContent,
        DialogTitle,
        DialogDescription,
        DialogClose,
    },
    play: openOverlay,
});

export const Default = meta.story({
    render: () => (
        <Example
            title="Remove this card?"
            body="You can add it again later from your settings."
        />
    ),
});

export const TopLayer = meta.story({
    render: () => (
        <Example
            title="Confirm it's you"
            body="Use your passkey to continue."
            layer="top"
        />
    ),
});

export const LongUnbreakable = meta.story({
    render: () => (
        <Example
            title={fixtures.unbreakableEmail}
            body={fixtures.unbreakableEmail}
        />
    ),
});

export const LongSentence = meta.story({
    render: () => <Example title={fixtures.longSentence} body={longText(4)} />,
});
