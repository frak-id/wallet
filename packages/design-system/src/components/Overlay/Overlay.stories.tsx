import { Overlay } from "@frak-labs/design-system/components/Overlay";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Overlays/Overlay",
    component: Overlay,
    parameters: { layout: "fullscreen" },
    decorators: [
        (Story) => (
            <div style={{ position: "relative", height: 200 }}>
                <Story />
            </div>
        ),
    ],
});

export const Default = meta.story({ args: { onClick: () => {} } });
