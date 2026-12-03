import { Stack } from "@frak-labs/design-system/components/Stack";
import { useTranslation } from "react-i18next";
import { LinkButton } from "@/module/common/component/LinkButton";
import * as layout from "../../tutorial.css";
import { tutorials } from "../../tutorials";
import { TutorialGallery } from "../TutorialGallery";
import { TutorialHeader } from "../TutorialHeader";

export function TutorialPage() {
    const { t } = useTranslation();
    return (
        <main className={layout.page}>
            <Stack space="xxl" align="center" className={layout.content}>
                <TutorialHeader
                    title={t("tutorial.title")}
                    intro={t("tutorial.intro")}
                />
                <TutorialGallery tutorials={tutorials} />
                <LinkButton to="/" variant="primary" size="large">
                    {t("tutorial.cta")}
                </LinkButton>
            </Stack>
        </main>
    );
}
