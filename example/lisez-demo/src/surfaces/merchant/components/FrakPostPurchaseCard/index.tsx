import { LogoFrakWithName } from "@frak-labs/design-system/icons";
import { personas } from "@/data/personas";
import { useFormatMoney } from "@/i18n/format";
import { useMerchantT } from "../format";
import { CoinsIcon, FrakGiftIllustration } from "../icons";
import * as styles from "./frakPostPurchaseCard.css";

/** `<frak-post-purchase>` on the thank-you page, in the referee-reward state. */
export function FrakPostPurchaseCard({
    reward,
    onAction,
}: {
    reward: number;
    onAction: () => void;
}) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const amount = money(reward, "reward");

    return (
        <div className={`${styles.card} ${styles.highlighted}`}>
            <div className={styles.cardLayout}>
                <div className={styles.cardLeft}>
                    <span className={styles.badge}>
                        {t("card.badge", { name: personas.camille.firstName })}
                    </span>
                    <p className={styles.message}>
                        {t("card.message", { reward: amount })}
                    </p>
                    <button
                        type="button"
                        className={styles.cta}
                        onClick={onAction}
                    >
                        {t("card.cta", { reward: amount })}
                        <CoinsIcon className={styles.ctaIcon} />
                    </button>
                </div>
                <div className={styles.cardRight}>
                    <FrakGiftIllustration
                        className={styles.giftIcon}
                        width={80}
                        height={80}
                    />
                    <LogoFrakWithName
                        className={styles.frakLogo}
                        width={42}
                        height={24}
                    />
                </div>
            </div>
        </div>
    );
}
