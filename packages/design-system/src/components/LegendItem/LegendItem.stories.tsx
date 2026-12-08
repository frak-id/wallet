import { LegendItem } from "@frak-labs/design-system/components/LegendItem";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Data/LegendItem",
    component: LegendItem,
    args: { swatchColor: "#3b5bfd", children: "Shares" },
});

export const Inline = meta.story({ args: { layout: "inline" } });

export const Stacked = meta.story({ args: { layout: "stacked" } });
