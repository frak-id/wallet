import { Button } from "@frak-labs/design-system/components/Button";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@frak-labs/design-system/components/Tooltip";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Overlays/Tooltip",
    component: Tooltip,
    subcomponents: { TooltipTrigger, TooltipContent },
});

export const Default = meta.story({
    render: () => (
        <Tooltip defaultOpen>
            <TooltipTrigger asChild>
                <Button width="auto" variant="secondary">
                    Hover me
                </Button>
            </TooltipTrigger>
            <TooltipContent>Copy your referral link</TooltipContent>
        </Tooltip>
    ),
});

export const WithoutArrow = meta.story({
    render: () => (
        <Tooltip defaultOpen>
            <TooltipTrigger asChild>
                <Button width="auto" variant="secondary">
                    Hover me
                </Button>
            </TooltipTrigger>
            <TooltipContent hideArrow>Copy your referral link</TooltipContent>
        </Tooltip>
    ),
});
