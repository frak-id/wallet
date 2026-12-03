import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import { resolveLang } from "@/i18n/config";
import * as layout from "../../tutorial.css";
import {
    shopifyMoreTutorials,
    shopifySetupVideo,
    shopifyThemeTutorials,
    type Tutorial,
} from "../../tutorials";
import { TutorialGallery } from "../TutorialGallery";
import { TutorialHeader } from "../TutorialHeader";
import { TutorialPlayer } from "../TutorialPlayer";

function GuideSection({
    title,
    intro,
    tutorials,
}: {
    title: string;
    intro: string;
    tutorials: readonly Tutorial[];
}) {
    return (
        <Stack space="l" className={layout.section}>
            <Stack space="xs" align="center">
                <Text as="h2" variant="heading2" color="primary">
                    {title}
                </Text>
                <Text as="p" color="secondary">
                    {intro}
                </Text>
            </Stack>
            <TutorialGallery tutorials={tutorials} />
        </Stack>
    );
}

export function ShopifyGuidePage() {
    const { t, i18n } = useTranslation();
    const title = t("tutorial.shopifySetup.title");
    return (
        <main className={layout.page}>
            <Stack space="xxl" align="center" className={layout.content}>
                <TutorialHeader
                    title={title}
                    intro={t("tutorial.shopifySetup.description")}
                />
                <TutorialPlayer
                    src={shopifySetupVideo[resolveLang(i18n.language)]}
                    title={title}
                    framed
                />
                <GuideSection
                    title={t("tutorial.shopifyTheme.title")}
                    intro={t("tutorial.shopifyTheme.intro")}
                    tutorials={shopifyThemeTutorials}
                />
                <GuideSection
                    title={t("tutorial.shopifyMore.title")}
                    intro={t("tutorial.shopifyMore.intro")}
                    tutorials={shopifyMoreTutorials}
                />
            </Stack>
        </main>
    );
}
