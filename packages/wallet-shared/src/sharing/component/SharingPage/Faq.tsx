import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@frak-labs/design-system/components/Accordion";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { Minus, Plus } from "lucide-react";
import { lazy, Suspense } from "react";
import * as styles from "./sharingPage.css";
import { rewardContext, type SharingReward, type SharingT } from "./types";

// Only shown inside a collapsed answer, so it stays off the page's boot path.
// A failed chunk load drops the breakdown rather than crashing the page.
const RewardBreakdown = lazy(() =>
    import("./RewardBreakdown").then(
        (module) => ({ default: module.RewardBreakdown }),
        () => ({ default: () => null })
    )
);

/**
 * The FAQ entries, in display order. `id` is the i18n key suffix (`faq.q1`), not
 * the array index — these keys are a merchant-override surface and must stay
 * stable across reordering. `slot` names extra content rendered under the answer;
 * `rewardOnly` entries are dropped when the merchant has no reward to describe.
 */
const FAQ_ITEMS = [
    { id: "1" },
    { id: "2", rewardOnly: true },
    { id: "3", rewardOnly: true },
    { id: "4" },
    { id: "5" },
    { id: "6", slot: "rewardBreakdown" },
] as const satisfies readonly {
    id: string;
    slot?: "rewardBreakdown";
    rewardOnly?: true;
}[];

export function Faq({ reward, t }: { reward: SharingReward; t: SharingT }) {
    const breakdown = reward.status === "ready" ? reward.breakdown : undefined;
    const isEmpty = reward.status === "empty";
    const context = rewardContext(reward);
    const items = FAQ_ITEMS.filter(
        (item) => !(isEmpty && "rewardOnly" in item)
    );

    return (
        <Stack as="section" space="m" className={styles.faqWrapper}>
            <Text as="h3" variant="heading3" className={styles.faqTitle}>
                {t("sdk.sharingPage.faq.title")}
            </Text>
            <Accordion type="single" collapsible className={styles.faqList}>
                {items.map((item) => (
                    <AccordionItem
                        key={item.id}
                        value={`faq-${item.id}`}
                        className={styles.faqItem}
                    >
                        <AccordionTrigger className={styles.faqTrigger}>
                            {t(`sdk.sharingPage.faq.q${item.id}`, context)}
                            <Plus
                                size={20}
                                className={`${styles.faqIcon} ${styles.faqIconPlus}`}
                            />
                            <Minus
                                size={20}
                                className={`${styles.faqIcon} ${styles.faqIconMinus}`}
                            />
                        </AccordionTrigger>
                        <AccordionContent>
                            <div className={styles.faqContent}>
                                {t(`sdk.sharingPage.faq.a${item.id}`, context)}
                                {"slot" in item &&
                                    item.slot === "rewardBreakdown" &&
                                    breakdown && (
                                        <Suspense fallback={null}>
                                            <RewardBreakdown
                                                referrer={breakdown.referrer}
                                                referee={breakdown.referee}
                                                minPurchaseValue={
                                                    breakdown.minPurchaseValue
                                                }
                                                plan={breakdown.plan}
                                                currency={breakdown.currency}
                                                t={t}
                                            />
                                        </Suspense>
                                    )}
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                ))}
            </Accordion>
        </Stack>
    );
}
