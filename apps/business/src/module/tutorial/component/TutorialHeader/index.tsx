import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import logo from "@/module/login/component/Login/logo-frak.svg";
import * as styles from "./tutorialHeader.css";

export function TutorialHeader({
    title,
    intro,
}: {
    title: string;
    intro: string;
}) {
    const { t } = useTranslation();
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
        </Stack>
    );
}
