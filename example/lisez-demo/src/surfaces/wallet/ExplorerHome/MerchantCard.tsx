import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useT } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import { walletMessages } from "../messages";
import type { Brand } from "./brands";
import * as styles from "./explorerHome.css";
import { LogoSlot } from "./LogoSlot";

/** A merchant card as `ExplorerCard` draws it: hero, logo cutout, name, reward lines. */
export function MerchantCard({ brand }: { brand: Brand }) {
    const t = useT(walletMessages);
    const money = useFormatMoney();
    return (
        <article className={styles.brandCard}>
            <div className={styles.hero}>
                <div
                    className={styles.brandHero}
                    style={{ background: brand.gradient }}
                >
                    <svg
                        width="100%"
                        height="100%"
                        viewBox="0 0 361 158.5"
                        preserveAspectRatio="xMidYMid slice"
                        aria-hidden="true"
                    >
                        {brand.art}
                    </svg>
                </div>
                <LogoSlot size={42}>
                    <span
                        className={styles.brandMark}
                        style={{
                            background: brand.mark.background,
                            color: brand.mark.ink,
                        }}
                    >
                        {brand.letter}
                    </span>
                </LogoSlot>
            </div>
            <div className={styles.body}>
                <Text as="h2" variant="body" weight="semiBold">
                    {brand.name}
                </Text>
                <Stack space="xxs">
                    <Text variant="bodySmall" weight="medium" color="success">
                        {t("explorer.offer.purchase", {
                            amount: money(brand.cashback, "reward"),
                        })}
                    </Text>
                    <Text variant="bodySmall" weight="medium">
                        {t("explorer.offer.share", {
                            amount: money(brand.share, "reward"),
                        })}
                    </Text>
                </Stack>
            </div>
        </article>
    );
}
