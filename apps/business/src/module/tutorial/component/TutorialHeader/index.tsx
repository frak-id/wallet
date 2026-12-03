import { Stack } from "@frak-labs/design-system/components/Stack";
import {
    Tabs,
    TabsList,
    TabsTrigger,
} from "@frak-labs/design-system/components/Tabs";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import { resolveLang, type SupportedLang, supportedLngs } from "@/i18n/config";
import { switchLanguage } from "@/i18n/loadBundle";
import logo from "@/module/login/component/Login/logo-frak.svg";
import * as styles from "./tutorialHeader.css";

export function TutorialHeader({
    title,
    intro,
}: {
    title: string;
    intro: string;
}) {
    const { t, i18n } = useTranslation();
    const labels: Record<SupportedLang, string> = {
        en: t("settings.language.options.en"),
        fr: t("settings.language.options.fr"),
    };
    return (
        <Stack space="m" align="center">
            <a href="https://frak.id" target="_blank" rel="noreferrer">
                <img
                    src={logo}
                    alt={t("auth.login.frakLabsLogoAlt")}
                    width={105}
                    height={40}
                    className={styles.logo}
                />
            </a>
            <Text as="h1" variant="heading1" color="primary">
                {title}
            </Text>
            <Text as="p" color="secondary">
                {intro}
            </Text>
            <Tabs
                value={resolveLang(i18n.language)}
                onValueChange={(value) =>
                    void switchLanguage(resolveLang(value))
                }
            >
                <TabsList aria-label={t("settings.language.title")}>
                    {supportedLngs.map((lng) => (
                        <TabsTrigger key={lng} value={lng} lang={lng}>
                            {labels[lng]}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
        </Stack>
    );
}
