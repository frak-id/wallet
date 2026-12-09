import { Button } from "@frak-labs/design-system/components/Button";
import { ResponsiveModal } from "@frak-labs/design-system/components/ResponsiveModal";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { CloseIcon } from "@frak-labs/design-system/icons";
import { vars } from "@frak-labs/design-system/theme";
import { useState } from "react";
import { fixtures, longText } from "#.storybook/fixtures";
import { openOverlay } from "#.storybook/openOverlay";
import preview from "#.storybook/preview";

function Example({ title, body }: { title: string; body: string }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button width="auto" onClick={() => setOpen(true)}>
                Open modal
            </Button>
            <ResponsiveModal
                open={open}
                onOpenChange={setOpen}
                title={title}
                description={body}
                header={
                    <Button
                        variant="ghost"
                        size="none"
                        width="auto"
                        aria-label="Close"
                        onClick={() => setOpen(false)}
                    >
                        <CloseIcon
                            width={24}
                            height={24}
                            color={vars.icon.secondary}
                        />
                    </Button>
                }
            >
                <Stack space="m">
                    <Text variant="heading4" align="center">
                        {title}
                    </Text>
                    <Text color="secondary" align="center">
                        {body}
                    </Text>
                    <Button onClick={() => setOpen(false)}>Got it</Button>
                </Stack>
            </ResponsiveModal>
        </>
    );
}

const meta = preview.meta({
    title: "Overlays/ResponsiveModal",
    component: ResponsiveModal,
    play: openOverlay,
});

export const Default = meta.story({
    render: () => (
        <Example
            title="Nothing to transfer"
            body="Your balance is empty for now."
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

export const LongContent = meta.story({
    render: () => <Example title={fixtures.longSentence} body={longText(30)} />,
});
