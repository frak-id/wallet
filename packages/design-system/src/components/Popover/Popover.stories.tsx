import { Button } from "@frak-labs/design-system/components/Button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@frak-labs/design-system/components/Popover";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { fixtures, longText } from "#.storybook/fixtures";
import { openOverlay } from "#.storybook/openOverlay";
import preview from "#.storybook/preview";

function Example({ body }: { body: string }) {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button width="auto" variant="secondary">
                    Open popover
                </Button>
            </PopoverTrigger>
            <PopoverContent>
                <Stack space="s">
                    <Text>{body}</Text>
                    <Button size="small">Apply</Button>
                </Stack>
            </PopoverContent>
        </Popover>
    );
}

const meta = preview.meta({
    title: "Overlays/Popover",
    component: Popover,
    subcomponents: { PopoverTrigger, PopoverContent },
    play: openOverlay,
});

export const Default = meta.story({
    render: () => <Example body="Filter by status." />,
});

export const LongUnbreakable = meta.story({
    render: () => <Example body={fixtures.unbreakableEmail} />,
});

export const LongSentence = meta.story({
    render: () => <Example body={longText(4)} />,
});
