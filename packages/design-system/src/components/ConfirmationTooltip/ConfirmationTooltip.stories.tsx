import { ConfirmationTooltip } from "@frak-labs/design-system/components/ConfirmationTooltip";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Overlays/ConfirmationTooltip",
    component: ConfirmationTooltip,
    args: { children: "Referral code applied" },
});

export const Default = meta.story();

export const Leaving = meta.story({ args: { isLeaving: true } });

export const LongUnbreakable = meta.story({
    args: {
        children:
            "firstname.lastname.example@averylongsubdomain123.example.org",
    },
});
