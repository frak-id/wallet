import { GlassButton } from "@frak-labs/design-system/components/GlassButton";
import { ShareIcon } from "@frak-labs/design-system/icons";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Overlays/GlassButton",
    component: GlassButton,
    args: { icon: <ShareIcon width={22} height={22} /> },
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

export const AsButton = meta.story({
    args: { as: "button", "aria-label": "Share" },
});

export const AsSpan = meta.story({ args: { as: "span" } });

export const Disabled = meta.story({
    args: { as: "button", "aria-label": "Share", disabled: true },
});
