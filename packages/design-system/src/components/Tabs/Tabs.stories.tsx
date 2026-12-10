import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@frak-labs/design-system/components/Tabs";
import { expect, within } from "storybook/test";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/Tabs",
    component: Tabs,
    subcomponents: { TabsList, TabsTrigger, TabsContent },
});

const labels = ["Overview", "Settings"];

export const Segmented = meta.story({
    render: () => (
        <Tabs defaultValue="Overview">
            <TabsList variant="segmented">
                {labels.map((label) => (
                    <TabsTrigger key={label} value={label} variant="segmented">
                        {label}
                    </TabsTrigger>
                ))}
            </TabsList>
        </Tabs>
    ),
});

export const Navigation = meta.story({
    render: () => (
        <Tabs defaultValue="Overview">
            <TabsList variant="navigation">
                {labels.map((label) => (
                    <TabsTrigger key={label} value={label} variant="navigation">
                        {label}
                    </TabsTrigger>
                ))}
            </TabsList>
        </Tabs>
    ),
});

export const SegmentedFullWidth = meta.story({
    render: () => (
        <div style={{ width: 280 }}>
            <Tabs defaultValue="Overview">
                <TabsList variant="segmented" fullWidth>
                    {labels.map((label) => (
                        <TabsTrigger
                            key={label}
                            value={label}
                            variant="segmented"
                            fullWidth
                        >
                            {label}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
        </div>
    ),
});

export const SegmentedFullWidthLongLabels = meta.story({
    render: () => (
        <div style={{ width: "100%", maxWidth: 334 }}>
            <Tabs defaultValue="all">
                <TabsList variant="segmented" fullWidth>
                    {[
                        ["all", "Toutes les langues"],
                        ["en", "English"],
                        ["fr", "Français"],
                    ].map(([value, label]) => (
                        <TabsTrigger
                            key={value}
                            value={value}
                            variant="segmented"
                            fullWidth
                        >
                            {label}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
        </div>
    ),
    play: async ({ canvasElement }) => {
        for (const tab of within(canvasElement).getAllByRole("tab")) {
            expect(tab.scrollWidth).toBeLessThanOrEqual(tab.clientWidth);
        }
    },
});

export const NavigationFullWidth = meta.story({
    render: () => (
        <div style={{ width: 280 }}>
            <Tabs defaultValue="Overview">
                <TabsList variant="navigation" fullWidth>
                    {labels.map((label) => (
                        <TabsTrigger
                            key={label}
                            value={label}
                            variant="navigation"
                            fullWidth
                        >
                            {label}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
        </div>
    ),
});

export const WithPanel = meta.story({
    render: () => (
        <Tabs defaultValue="a">
            <TabsList>
                <TabsTrigger value="a">Panel</TabsTrigger>
            </TabsList>
            <TabsContent value="a">Panel content</TabsContent>
        </Tabs>
    ),
});

export const DisabledTrigger = meta.story({
    render: () => (
        <Tabs defaultValue="a">
            <TabsList>
                <TabsTrigger value="a">Enabled</TabsTrigger>
                <TabsTrigger value="b" disabled>
                    Disabled
                </TabsTrigger>
            </TabsList>
        </Tabs>
    ),
});

export const LongSegmentedLabels = meta.story({
    render: () => (
        <Tabs defaultValue={fixtures.unbreakableEmail}>
            <TabsList variant="segmented">
                {[
                    fixtures.unbreakableEmail,
                    fixtures.nonLatin,
                    fixtures.singleChar,
                    fixtures.hugeNumber,
                    "Another",
                ].map((label) => (
                    <TabsTrigger key={label} value={label} variant="segmented">
                        {label}
                    </TabsTrigger>
                ))}
            </TabsList>
        </Tabs>
    ),
});

export const ManyNavigationLabels = meta.story({
    render: () => (
        <Tabs defaultValue="Overview">
            <TabsList variant="navigation">
                {[
                    "Overview",
                    "Members",
                    "Campaigns",
                    "Integrations",
                    "Notifications",
                    "Billing",
                ].map((label) => (
                    <TabsTrigger key={label} value={label} variant="navigation">
                        {label}
                    </TabsTrigger>
                ))}
            </TabsList>
        </Tabs>
    ),
});
