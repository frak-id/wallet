import { Badge } from "@frak-labs/design-system/components/Badge";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { ClockIcon } from "@frak-labs/design-system/icons";
import { useTranslation } from "react-i18next";
import { InstructionList } from "@/module/common/component/InstructionList";
import type { CampaignView } from "../../campaignView";
import type { RewardOffer } from "../../rewardOffer";
import * as styles from "./index.css";
import { PromotionNotice } from "./PromotionNotice";
import { RewardList } from "./RewardList";

export function CampaignInfoSection({
    view,
    offer,
    merchantName,
}: {
    view: CampaignView | null;
    offer: RewardOffer;
    merchantName: string;
}) {
    const { t } = useTranslation();
    return (
        <>
            {view?.status === "upcoming" && view.formattedStartDate && (
                <Badge
                    variant="info"
                    size="medium"
                    className={styles.startingBadge}
                >
                    <Inline as="span" space="xxs" alignY="center">
                        <ClockIcon width={14} height={14} />
                        {t("explorer.detail.startingOn", {
                            date: view.formattedStartDate,
                        })}
                    </Inline>
                </Badge>
            )}
            <PromotionNotice offer={offer} merchantName={merchantName} />
            {view && (
                <RewardList
                    view={view}
                    offer={offer}
                    merchantName={merchantName}
                />
            )}
            <InstructionList
                title={t("explorer.detail.instructions")}
                steps={[
                    {
                        title: t("explorer.detail.step1Title"),
                        description: t("explorer.detail.step1Description"),
                    },
                    {
                        title: t("explorer.detail.step2Title", {
                            amount: offer.share?.amount ?? "",
                        }),
                        description: t("explorer.detail.step2Description", {
                            name: merchantName,
                        }),
                    },
                    {
                        title: t("explorer.detail.step3Title"),
                        description: t("explorer.detail.step3Description"),
                    },
                ]}
            />
        </>
    );
}
