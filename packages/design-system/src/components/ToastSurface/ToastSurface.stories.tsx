import { ConfirmationTooltip } from "@frak-labs/design-system/components/ConfirmationTooltip";
import { ToastSurface } from "@frak-labs/design-system/components/ToastSurface";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";
import { toastOffset } from "#.storybook/toastOffset.css";

const meta = preview.meta({
    title: "Overlays/ToastSurface",
    component: ToastSurface,
    args: {
        children: (
            <ConfirmationTooltip>Referral code applied</ConfirmationTooltip>
        ),
    },
    decorators: [
        (Story) => (
            <div
                style={{
                    position: "relative",
                    width: "min(360px, 100vw)",
                    height: 144,
                    border: "1px solid #ddd",
                }}
            >
                <Story />
            </div>
        ),
    ],
});

export const TopCenter = meta.story({ args: { placement: "top-center" } });

export const TopOffset = meta.story({
    args: { className: toastOffset },
});

export const LongUnbreakable = meta.story({
    args: {
        children: (
            <ConfirmationTooltip>
                {fixtures.unbreakableEmail}
            </ConfirmationTooltip>
        ),
    },
});

export const LongSentence = meta.story({
    args: {
        children: (
            <ConfirmationTooltip>{fixtures.longSentence}</ConfirmationTooltip>
        ),
    },
});
