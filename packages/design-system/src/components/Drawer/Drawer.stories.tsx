import { Button } from "@frak-labs/design-system/components/Button";
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle,
    DrawerTrigger,
} from "@frak-labs/design-system/components/Drawer";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import type { ComponentProps } from "react";
import { fixtures, longText } from "#.storybook/fixtures";
import { openOverlay } from "#.storybook/openOverlay";
import preview from "#.storybook/preview";

function Example({
    title,
    body,
    ...content
}: {
    title: string;
    body: string;
} & Pick<
    ComponentProps<typeof DrawerContent>,
    "surface" | "edgeToEdge" | "hideHandle"
>) {
    return (
        <Drawer>
            <DrawerTrigger asChild>
                <Button width="auto">Open drawer</Button>
            </DrawerTrigger>
            <DrawerContent {...content}>
                <Stack space="m">
                    <DrawerHeader>
                        <DrawerTitle asChild>
                            <Text variant="heading4">{title}</Text>
                        </DrawerTitle>
                        <DrawerDescription asChild>
                            <Text color="secondary">{body}</Text>
                        </DrawerDescription>
                    </DrawerHeader>
                    <DrawerFooter>
                        <Button>Continue</Button>
                    </DrawerFooter>
                </Stack>
            </DrawerContent>
        </Drawer>
    );
}

const meta = preview.meta({
    title: "Overlays/Drawer",
    component: Drawer,
    subcomponents: {
        DrawerTrigger,
        DrawerContent,
        DrawerHeader,
        DrawerTitle,
        DrawerDescription,
        DrawerFooter,
    },
    play: openOverlay,
});

export const Default = meta.story({
    render: () => (
        <Example title="Sort by" body="Pick the order of the list." />
    ),
});

export const MutedSurface = meta.story({
    render: () => (
        <Example
            title="Sort by"
            body="Pick the order of the list."
            surface="muted"
        />
    ),
});

export const EdgeToEdge = meta.story({
    render: () => (
        <Example
            title="Sort by"
            body="Pick the order of the list."
            edgeToEdge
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

export const WithoutHandle = meta.story({
    render: () => (
        <Example
            title="Sort by"
            body="Pick the order of the list."
            hideHandle
        />
    ),
});

export const LongContent = meta.story({
    render: () => <Example title={fixtures.longSentence} body={longText(30)} />,
});
