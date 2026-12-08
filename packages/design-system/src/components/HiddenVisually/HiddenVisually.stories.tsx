import { HiddenVisually } from "@frak-labs/design-system/components/HiddenVisually";
import { Text } from "@frak-labs/design-system/components/Text";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Typography/HiddenVisually",
    component: HiddenVisually,
});

export const ScreenReaderOnly = meta.story({
    render: () => (
        <Text>
            Balance
            <HiddenVisually> in euros, updated just now</HiddenVisually>
        </Text>
    ),
});
