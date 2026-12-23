import { Box } from "@frak-labs/design-system/components/Box";
import { Text } from "@frak-labs/design-system/components/Text";
import {
    CopyIcon,
    LogoFrakWithName,
    ShareIcon,
} from "@frak-labs/design-system/icons";
import { clsx } from "clsx";
import { BookCover, LisezLogo } from "@/art";
import { useDemoNav } from "@/core/store";
import { books, heroBookId } from "@/data/books";
import { useT } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import type { FrakSharingPageProps } from "@/surfaces/contracts";
import { sharingMessages } from "../messages";
import { Faq } from "./Faq";
import { RewardCard } from "./RewardCard";
import { Steps } from "./Steps";
import * as styles from "./sharingPage.css";

/** The book being recommended, with what each side earns. */
function BookHero() {
    const t = useT(sharingMessages);
    const money = useFormatMoney();
    const book = books[heroBookId];
    return (
        <section className={styles.bookHero}>
            <span className={styles.bookCover}>
                <BookCover bookId={heroBookId} variant="standing" />
            </span>
            <Text as="span" variant="bodySmall" weight="medium">
                {book.title} · {book.author}
            </Text>
            <Text as="span" variant="bodySmall" color="tertiary">
                {t("friendReward", {
                    reward: money(book.refereeReward, "reward"),
                })}
            </Text>
        </section>
    );
}

/** `wallet.frak.id/sharing` as the SDK opens it after a purchase. */
export function FrakSharingPage({ inert = false }: FrakSharingPageProps) {
    const t = useT(sharingMessages);
    const { next } = useDemoNav();

    return (
        <div
            className={clsx(styles.container, inert && styles.inert)}
            aria-hidden={inert || undefined}
        >
            <header className={styles.header}>
                <Box display="flex" alignItems="center" gap="m">
                    <span className={styles.merchantLogo}>
                        <LisezLogo variant="monogram" />
                    </span>
                    <LogoFrakWithName className={styles.logo} />
                </Box>
                <button type="button" className={styles.dismissButton}>
                    {t("dismiss")}
                </button>
            </header>

            <main className={styles.main}>
                <RewardCard />

                <section className={styles.rewardIntro}>
                    <Text as="h2" variant="heading2">
                        {t("rewardTitle", { title: books[heroBookId].title })}
                    </Text>
                    <Text variant="bodySmall" color="secondary">
                        {t("rewardTagline")}
                    </Text>
                </section>

                <BookHero />

                <Steps />

                <Faq />

                <nav className={styles.legalLinks}>
                    <span className={styles.legalLink}>{t("legalHelp")}</span>
                    <span className={styles.legalLink}>
                        {t("legalPrivacy")}
                    </span>
                    <span className={styles.legalLink}>{t("legalTerms")}</span>
                </nav>
            </main>

            <footer className={styles.footer}>
                <button
                    type="button"
                    className={styles.shareButton}
                    onClick={inert ? undefined : next}
                >
                    {t("share")}
                    <ShareIcon width={16} height={16} />
                </button>
                <button type="button" className={styles.copyButton}>
                    {t("copy")}
                    <CopyIcon width={16} height={16} />
                </button>
            </footer>
        </div>
    );
}
