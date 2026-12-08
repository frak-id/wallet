import { BannerStack } from "@frak-labs/design-system/components/BannerStack";
import { StatusBanner } from "@frak-labs/design-system/components/StatusBanner";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/BannerStack",
    component: BannerStack,
    decorators: [
        (Story) => (
            <div
                style={{
                    position: "relative",
                    width: "min(360px, 100vw)",
                    height: 400,
                    border: "1px solid #ddd",
                }}
            >
                <Story />
            </div>
        ),
    ],
});

export const OneBanner = meta.story({
    args: { children: <StatusBanner title="You are offline" /> },
});

export const LongUnbreakable = meta.story({
    args: {
        children: [
            <StatusBanner
                key="email"
                title={fixtures.unbreakableEmail}
                onDismiss={() => {}}
                dismissLabel="Dismiss"
            />,
            <StatusBanner key="char" title={fixtures.singleChar} />,
        ],
    },
});

export const LongSentence = meta.story({
    args: {
        children: (
            <StatusBanner
                title={fixtures.longSentence}
                description={fixtures.longSentence}
                onDismiss={() => {}}
                dismissLabel="Dismiss"
            />
        ),
    },
});

export const ThreeBanners = meta.story({
    args: {
        children: [
            <StatusBanner key="offline" title="You are offline" />,
            <StatusBanner
                key="pairing"
                title="Pairing in progress"
                description="Keep this screen open."
                onDismiss={() => {}}
                dismissLabel="Dismiss"
            />,
            <StatusBanner key="update" role="alert" title="Update required" />,
        ],
    },
});
