import { Button } from "@frak-labs/design-system/components/Button";
import { InfoIcon } from "@frak-labs/design-system/icons";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/Button",
    component: Button,
    args: { children: "Button", width: "auto" },
});

export const Primary = meta.story({ args: { variant: "primary" } });

export const Secondary = meta.story({ args: { variant: "secondary" } });

export const Ghost = meta.story({ args: { variant: "ghost" } });

export const Destructive = meta.story({ args: { variant: "destructive" } });

export const Filter = meta.story({
    args: { variant: "filter", size: "filter" },
});

export const Small = meta.story({ args: { size: "small" } });

export const Medium = meta.story({ args: { size: "medium" } });

export const Large = meta.story({ args: { size: "large" } });

export const SizeNone = meta.story({ args: { size: "none" } });

export const SizeFilter = meta.story({ args: { size: "filter" } });

export const Disabled = meta.story({
    args: { variant: "primary", disabled: true },
});

export const DisabledSecondary = meta.story({
    args: { variant: "secondary", disabled: true },
});

export const DisabledGhost = meta.story({
    args: { variant: "ghost", disabled: true },
});

export const DisabledDestructive = meta.story({
    args: { variant: "destructive", disabled: true },
});

export const DisabledFilter = meta.story({
    args: { variant: "filter", disabled: true },
});

export const Loading = meta.story({
    args: { loading: true, children: "Loading" },
});

export const FullWidth = meta.story({
    args: { width: "full", children: "Full width" },
    decorators: [
        (Story) => (
            <div style={{ width: 200 }}>
                <Story />
            </div>
        ),
    ],
});

export const LargeText = meta.story({
    args: { fontSize: "xl", size: "medium", children: "Big" },
});

export const WithIcons = meta.story({
    args: {
        icon: <InfoIcon width={20} height={20} />,
        rightIcon: <InfoIcon width={20} height={20} />,
        children: "Both icons",
    },
});

export const AsLink = meta.story({
    args: { as: "a", href: "#link", variant: "secondary", children: "Link" },
});

export const AsLinkDisabled = meta.story({
    args: {
        as: "a",
        href: "#link",
        "aria-disabled": "true",
        children: "Link",
    },
});

export const LongLabel = meta.story({
    args: { children: fixtures.unbreakableEmail },
});

export const LongSentence = meta.story({
    args: { children: fixtures.longSentence },
});

export const SingleCharacter = meta.story({
    args: { children: fixtures.singleChar },
});

export const HugeNumber = meta.story({
    args: { children: fixtures.hugeNumber },
});

export const NonLatinAndEmoji = meta.story({
    args: { children: fixtures.nonLatin },
});
