import { LogoFrakWithName } from "@frak-labs/design-system/icons";
import { useFormatMoney } from "@/i18n/format";
import { useMerchantT } from "../format";
import { CheckIcon, CoinsIcon, FrakGiftIllustration } from "../icons";
import * as page from "../page.css";
import * as styles from "./frakShare.css";

type FrakShareProps = {
    /** `shared`: the link is out, the block invites the reader to follow her earnings. */
    shared: boolean;
    reward: number;
    onAction: () => void;
};

/** `<frak-button-share>` under the cover: the reward pitch, then the share button. */
export function FrakShareBlock({ shared, reward, onAction }: FrakShareProps) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const amount = money(reward, "reward");

    return (
        <div className={styles.block}>
            <div className={styles.head}>
                <FrakGiftIllustration
                    className={styles.gift}
                    width={34}
                    height={34}
                />
                <LogoFrakWithName
                    className={styles.logo}
                    width={42}
                    height={24}
                />
            </div>
            {shared ? (
                <>
                    <span className={styles.badge}>
                        <CheckIcon size={12} strokeWidth={2.6} />
                        {t("share.sharedBadge")}
                    </span>
                    <p className={styles.message}>
                        {t("share.sharedMessage", { reward: amount })}
                    </p>
                </>
            ) : (
                <p className={styles.message}>
                    {t("share.title", { reward: amount })}
                </p>
            )}
            <button
                type="button"
                className={`${styles.cta} ${page.hint}`}
                onClick={onAction}
            >
                {shared
                    ? t("share.sharedCta")
                    : t("share.cta", { reward: amount })}
                <CoinsIcon className={styles.ctaIcon} />
            </button>
        </div>
    );
}

/** The same button repeated in the formats card, under the buy buttons. */
export function FrakShareCompact({ shared, reward, onAction }: FrakShareProps) {
    const t = useMerchantT();
    const money = useFormatMoney();

    return (
        <button type="button" className={styles.compact} onClick={onAction}>
            <FrakGiftIllustration
                className={styles.compactGift}
                width={24}
                height={24}
            />
            {shared
                ? t("share.sharedCta")
                : t("share.compact", { reward: money(reward, "reward") })}
            <LogoFrakWithName
                className={styles.compactLogo}
                width={36}
                height={20}
            />
        </button>
    );
}
