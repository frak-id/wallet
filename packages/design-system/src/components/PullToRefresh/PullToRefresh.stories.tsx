import { PullToRefresh } from "@frak-labs/design-system/components/PullToRefresh";
import { Text } from "@frak-labs/design-system/components/Text";
import { useRef } from "react";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/PullToRefresh",
    component: PullToRefresh,
    parameters: { layout: "padded" },
});

export const Default = meta.story({
    render: () => {
        const scrollRef = useRef<HTMLDivElement>(null);
        return (
            <div
                ref={scrollRef}
                style={{ width: 320, height: 320, overflowY: "auto" }}
            >
                <PullToRefresh
                    scrollContainerRef={scrollRef}
                    onRefresh={() => new Promise((r) => setTimeout(r, 800))}
                >
                    <Text>Pull down on a touch device to refresh.</Text>
                </PullToRefresh>
            </div>
        );
    },
});
