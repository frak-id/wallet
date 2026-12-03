import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import { resolveLang } from "@/i18n/config";
import * as layout from "../../tutorial.css";
import { shopifySetupVideo, shopifyThemeTutorials } from "../../tutorials";
import { TutorialGallery } from "../TutorialGallery";
import { TutorialHeader } from "../TutorialHeader";
import { TutorialPlayer } from "../TutorialPlayer";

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
                <Stack space="l" className={layout.section}>
                    <Stack space="xs" align="center">
                        <Text as="h2" variant="heading2" color="primary">
                            {t("tutorial.shopifyTheme.title")}
                        </Text>
                        <Text as="p" color="secondary">
                            {t("tutorial.shopifyTheme.intro")}
                        </Text>
                    </Stack>
                    <TutorialGallery tutorials={shopifyThemeTutorials} />
                </Stack>
            </Stack>
        </main>
    );
}
