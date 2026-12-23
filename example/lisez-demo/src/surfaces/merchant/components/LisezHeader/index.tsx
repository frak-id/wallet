import { LisezLogo } from "@/art";
import { useMerchantT } from "../format";
import {
    BasketIcon,
    BurgerIcon,
    MailIcon,
    SearchIcon,
    UserIcon,
} from "../icons";
import * as styles from "./lisezHeader.css";

/** lisez.com mobile header: dark-red bar, then the search field on the page background. */
export function LisezHeader({ search = true }: { search?: boolean }) {
    const t = useMerchantT();
    return (
        <>
            <header className={styles.bar}>
                <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={t("header.menu")}
                >
                    <BurgerIcon size={34} strokeWidth={1.2} />
                </button>
                <span className={styles.logo}>
                    <LisezLogo tone="paper" variant="wordmark" />
                </span>
                <nav className={styles.actions}>
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={t("header.newsletter")}
                    >
                        <MailIcon size={24} />
                    </button>
                    <button
                        type="button"
                        className={styles.dividedButton}
                        aria-label={t("header.account")}
                    >
                        <UserIcon size={26} />
                    </button>
                    <button
                        type="button"
                        className={styles.dividedButton}
                        aria-label={t("header.cart")}
                    >
                        <BasketIcon size={26} />
                    </button>
                </nav>
            </header>
            {search && (
                <div className={styles.searchStrip}>
                    <div className={styles.search}>
                        <SearchIcon size={30} className={styles.searchIcon} />
                        <span>{t("header.search")}</span>
                    </div>
                </div>
            )}
        </>
    );
}
