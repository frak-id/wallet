import "@frak-labs/design-system/global";
import { TooltipProvider } from "@frak-labs/design-system/components/Tooltip";
import addonA11y from "@storybook/addon-a11y";
import addonDocs from "@storybook/addon-docs";
import { definePreview } from "@storybook/react-vite";
import "./fonts.css";
import "./preview-page.css";

export default definePreview({
    addons: [addonDocs(), addonA11y()],
    decorators: [
        (Story) => (
            <TooltipProvider>
                <Story />
            </TooltipProvider>
        ),
    ],
    parameters: {
        layout: "centered",
        a11y: { test: "todo" },
    },
    tags: ["autodocs"],
});
