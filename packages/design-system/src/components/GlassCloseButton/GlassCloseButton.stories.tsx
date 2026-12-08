import { GlassCloseButton } from "@frak-labs/design-system/components/GlassCloseButton";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Overlays/GlassCloseButton",
    component: GlassCloseButton,
    args: { "aria-label": "Close", onClick: () => {} },
    decorators: [
        (Story) => (
            <div
                style={{
                    padding: 32,
                    background: "linear-gradient(135deg, #3b5bfd, #2fa66b)",
                }}
            >
                <Story />
            </div>
        ),
    ],
});

export const Default = meta.story();

export const Disabled = meta.story({ args: { disabled: true } });
