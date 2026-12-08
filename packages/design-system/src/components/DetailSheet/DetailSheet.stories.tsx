import { Button } from "@frak-labs/design-system/components/Button";
import {
    DetailSheet,
    DetailSheetActions,
    DetailSheetBody,
    DetailSheetFooter,
    DetailSheetHero,
} from "@frak-labs/design-system/components/DetailSheet";
import { GlassButton } from "@frak-labs/design-system/components/GlassButton";
import { GlassCloseButton } from "@frak-labs/design-system/components/GlassCloseButton";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { ShareIcon } from "@frak-labs/design-system/icons";
import type { ComponentProps } from "react";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

function Actions() {
    return (
        <DetailSheetActions>
            <GlassCloseButton aria-label="Close" onClick={() => {}} />
            <GlassButton
                as="button"
                aria-label="Share"
                icon={<ShareIcon width={22} height={22} />}
            />
        </DetailSheetActions>
    );
}

function Example({
    title,
    hero = "image",
    ...sheet
}: { title: string; hero?: "image" | "overlay" } & ComponentProps<
    typeof DetailSheet
>) {
    return (
        <div
            style={{
                width: 320,
                height: 520,
                overflowY: "auto",
                transform: "translateZ(0)",
                border: "1px solid #ddd",
                borderRadius: 24,
            }}
        >
            <DetailSheet {...sheet}>
                {hero === "image" ? (
                    <DetailSheetHero height={200}>
                        <div
                            style={{
                                height: "100%",
                                background:
                                    "linear-gradient(135deg, #3b5bfd, #2fa66b)",
                            }}
                        />
                        <Actions />
                    </DetailSheetHero>
                ) : (
                    <DetailSheetHero height={200} surface="overlay">
                        <Actions />
                    </DetailSheetHero>
                )}
                <DetailSheetBody>
                    <Stack space="xs">
                        <Text variant="heading4">{title}</Text>
                        <Text color="secondary">
                            Earn up to 20 € for each friend who buys.
                        </Text>
                    </Stack>
                </DetailSheetBody>
                <DetailSheetFooter>
                    <Button>Share the offer</Button>
                </DetailSheetFooter>
            </DetailSheet>
        </div>
    );
}

const meta = preview.meta({
    title: "Overlays/DetailSheet",
    component: DetailSheet,
    subcomponents: {
        DetailSheetHero,
        DetailSheetActions,
        DetailSheetBody,
        DetailSheetFooter,
    },
});

export const HeroImage = meta.story({
    render: () => <Example title="Le Petit Café" />,
});

export const HeroOverlay = meta.story({
    render: () => <Example title="Le Petit Café" hero="overlay" />,
});

export const SurfaceBackground2 = meta.story({
    render: () => <Example title="Le Petit Café" surface="background2" />,
});

export const LongUnbreakableTitle = meta.story({
    render: () => <Example title={fixtures.unbreakableEmail} />,
});

export const NonLatinAndEmojiTitle = meta.story({
    render: () => <Example title={fixtures.nonLatin} />,
});
