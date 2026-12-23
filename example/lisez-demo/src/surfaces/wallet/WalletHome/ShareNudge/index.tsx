import { Button } from "@frak-labs/design-system/components/Button";
import { Card } from "@frak-labs/design-system/components/Card";
import { IconCircle } from "@frak-labs/design-system/components/IconCircle";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { ShareIcon } from "@frak-labs/design-system/icons";
import { motion } from "motion/react";
import { maxReferrerReward } from "@/data/books";
import { useT } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import { TapHalo } from "../../components/TapHalo";
import { walletMessages } from "../../messages";

/** Once her reward is collected, Camille is invited to recommend more lisez.com books. */
export function ShareNudge({ onOpen }: { onOpen: () => void }) {
    const t = useT(walletMessages);
    const money = useFormatMoney();
    return (
        <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
            <Card>
                <Stack space="m">
                    <Inline space="s" alignY="top" wrap={false}>
                        <IconCircle size="md" tone="action">
                            <ShareIcon width={20} height={20} />
                        </IconCircle>
                        <Stack space="xxs">
                            <Text variant="body" weight="semiBold">
                                {t("nudge.books.title")}
                            </Text>
                            <Text variant="bodySmall" color="secondary">
                                {t("nudge.books.description", {
                                    amount: money(maxReferrerReward, "reward"),
                                })}
                            </Text>
                        </Stack>
                    </Inline>
                    <TapHalo active>
                        <Button size="small" onClick={onOpen}>
                            {t("nudge.books.cta")}
                        </Button>
                    </TapHalo>
                </Stack>
            </Card>
        </motion.div>
    );
}
