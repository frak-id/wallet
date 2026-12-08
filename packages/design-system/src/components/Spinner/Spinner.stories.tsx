import { Spinner } from "@frak-labs/design-system/components/Spinner";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/Spinner",
    component: Spinner,
});

export const Medium = meta.story({ args: { size: "m" } });

export const Small = meta.story({ args: { size: "s" } });

export const Large = meta.story({ args: { size: "l" } });
