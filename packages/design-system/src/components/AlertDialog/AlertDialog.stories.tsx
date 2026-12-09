import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@frak-labs/design-system/components/AlertDialog";
import { Button } from "@frak-labs/design-system/components/Button";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { fixtures, longText } from "#.storybook/fixtures";
import { openOverlay } from "#.storybook/openOverlay";
import preview from "#.storybook/preview";

function Example({
    title,
    body,
    action = "Delete",
}: {
    title: string;
    body: string;
    action?: string;
}) {
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button width="auto" variant="destructive">
                    Open alert dialog
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <Stack space="m">
                    <Stack space="xs">
                        <AlertDialogTitle>{title}</AlertDialogTitle>
                        <AlertDialogDescription>{body}</AlertDialogDescription>
                    </Stack>
                    <Stack space="xs">
                        <AlertDialogAction asChild>
                            <Button variant="destructive">{action}</Button>
                        </AlertDialogAction>
                        <AlertDialogCancel asChild>
                            <Button variant="secondary">Cancel</Button>
                        </AlertDialogCancel>
                    </Stack>
                </Stack>
            </AlertDialogContent>
        </AlertDialog>
    );
}

const meta = preview.meta({
    title: "Overlays/AlertDialog",
    component: AlertDialog,
    subcomponents: {
        AlertDialogContent,
        AlertDialogTrigger,
        AlertDialogTitle,
        AlertDialogDescription,
        AlertDialogAction,
        AlertDialogCancel,
    },
    play: openOverlay,
});

export const Default = meta.story({
    render: () => (
        <Example title="Delete this campaign?" body="This cannot be undone." />
    ),
});

export const LongUnbreakable = meta.story({
    render: () => (
        <Example
            title={fixtures.unbreakableEmail}
            body={fixtures.unbreakableEmail}
            action={fixtures.unbreakableEmail}
        />
    ),
});

export const LongSentence = meta.story({
    render: () => (
        <Example
            title={fixtures.longSentence}
            body={longText(4)}
            action={fixtures.longSentence}
        />
    ),
});

export const NonLatinAndEmoji = meta.story({
    render: () => (
        <Example title={fixtures.nonLatin} body={fixtures.nonLatin} />
    ),
});
