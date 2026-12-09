import { Avatar } from "@frak-labs/design-system/components/Avatar";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/Avatar",
    component: Avatar,
    args: { name: "Ada Lovelace" },
});

export const Medium = meta.story({ args: { size: "m" } });

export const Small = meta.story({ args: { size: "s" } });

export const TwoWords = meta.story({ args: { name: "Grace Hopper" } });

export const ThreeWords = meta.story({
    args: { name: "Jean Baptiste Poquelin" },
});

export const OneWord = meta.story({ args: { name: "Frak" } });

export const EmailAsName = meta.story({
    args: { name: fixtures.unbreakableEmail },
});

export const SingleCharacter = meta.story({
    args: { name: fixtures.singleChar },
});

export const HugeNumber = meta.story({ args: { name: fixtures.hugeNumber } });

export const NonLatinAndEmoji = meta.story({
    args: { name: fixtures.nonLatin },
});

export const EmptyName = meta.story({ args: { name: fixtures.empty } });

export const SurrogatePairName = meta.story({ args: { name: "🎉🚀" } });
