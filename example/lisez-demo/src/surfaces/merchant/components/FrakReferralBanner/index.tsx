import { LogoFrakWithName } from "@frak-labs/design-system/icons";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { PersonaAvatar } from "@/art";
import { type BookId, books } from "@/data/books";
import { personas } from "@/data/personas";
import { useFormatMoney } from "@/i18n/format";
import { useDelayedFlag } from "@/shell/useDelayedFlag";
import { useMerchantT } from "../format";
import * as styles from "./frakReferralBanner.css";

/** How long the SDK takes to resolve the referral before the banner shows. */
const RESOLVE_DELAY_MS = 500;

/** `<frak-banner>` in referral mode, as Inès sees it on the book Camille recommended. */
export function FrakReferralBanner({ bookId }: { bookId: BookId }) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const visible = useDelayedFlag(RESOLVE_DELAY_MS);
    const [dismissed, setDismissed] = useState(false);

    return (
        <AnimatePresence>
            {visible && !dismissed && (
                <motion.div
                    className={styles.slot}
                    initial={{ height: 0 }}
                    animate={{ height: "auto" }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
                >
                    <div className={styles.placement}>
                        <div className={styles.referral} role="alert">
                            <div className={styles.iconWrapper}>
                                <PersonaAvatar
                                    persona="camille"
                                    size={40}
                                    ring="none"
                                />
                            </div>
                            <div className={styles.body}>
                                <p className={styles.title}>
                                    {t("banner.title", {
                                        name: personas.camille.firstName,
                                    })}
                                </p>
                                <p className={styles.description}>
                                    {t("banner.description", {
                                        reward: money(
                                            books[bookId].refereeReward,
                                            "reward"
                                        ),
                                    })}
                                </p>
                                <button
                                    type="button"
                                    className={styles.cta}
                                    onClick={() => setDismissed(true)}
                                >
                                    {t("banner.cta")}
                                </button>
                            </div>
                            <LogoFrakWithName
                                className={styles.frakLogo}
                                width={42}
                                height={24}
                            />
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
