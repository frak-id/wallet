import { Stack } from "@frak-labs/design-system/components/Stack";
import { useTranslation } from "react-i18next";
import { resolveLang } from "@/i18n/config";
import * as layout from "../../tutorial.css";
import { shopifySetupVideo } from "../../tutorials";
import { TutorialHeader } from "../TutorialHeader";
import * as frame from "./shopifyGuidePage.css";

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
                <div className={frame.bezel}>
                    {/* biome-ignore lint/a11y/useMediaCaption: silent screen recording, no audio track to caption */}
                    <video
                        controls
                        playsInline
                        preload="metadata"
                        width={1280}
                        height={800}
                        src={shopifySetupVideo[resolveLang(i18n.language)]}
                        aria-label={t("tutorial.videoLabel", { title })}
                        className={frame.video}
                    />
                </div>
            </Stack>
        </main>
    );
}
