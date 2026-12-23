import { BookCover, LisezLogo, SceneArt } from "@/art";
import { useDemoNav } from "@/core/store";
import { type BookId, bestsellers, books, heroBookId } from "@/data/books";
import { useFormatMoney } from "@/i18n/format";
import type { StoreHomeProps } from "@/surfaces/contracts";
import { useMerchantT } from "../components/format";
import { LisezHeader } from "../components/LisezHeader";
import * as page from "../components/page.css";
import * as styles from "./storeHome.css";

const picks: readonly BookId[] = [
    heroBookId,
    ...bestsellers.filter((id) => id !== heroBookId).reverse(),
];

const FOOTER_LINKS = [
    "footer.help",
    "footer.delivery",
    "footer.terms",
    "footer.legal",
] as const;

function Rail({
    title,
    ids,
    ranked = false,
}: {
    title: string;
    ids: readonly BookId[];
    ranked?: boolean;
}) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const { next } = useDemoNav();

    return (
        <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{title}</h2>
            <div className={styles.rail}>
                {ids.map((id, index) => {
                    const book = books[id];
                    const isHero = id === heroBookId;
                    return (
                        <div key={id} className={styles.card}>
                            <button
                                type="button"
                                className={styles.cover}
                                aria-label={book.title}
                                onClick={isHero ? next : undefined}
                            >
                                <BookCover bookId={id} variant="flat" />
                                {ranked && (
                                    <span className={styles.rank}>
                                        {index + 1}
                                    </span>
                                )}
                            </button>
                            <span className={styles.author}>{book.author}</span>
                            <span className={styles.imprint}>
                                {book.imprint}
                            </span>
                            <span className={styles.bookTitle}>
                                {book.title}
                            </span>
                            {ranked && (
                                <span className={styles.price}>
                                    {money(book.price)}
                                </span>
                            )}
                            <button
                                type="button"
                                className={`${page.button({ size: "small" })} ${isHero ? page.hint : ""}`}
                                onClick={isHero ? next : undefined}
                            >
                                {t("home.buy")}
                            </button>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

export function StoreHome(_props: StoreHomeProps) {
    const t = useMerchantT();
    const { next } = useDemoNav();

    return (
        <div className={page.screen}>
            <div className={page.scroll}>
                <LisezHeader />

                <section className={styles.hero}>
                    <h1 className={styles.heroTitle}>{t("home.heroTitle")}</h1>
                    <p className={styles.heroText}>{t("home.heroText")}</p>
                    <button
                        type="button"
                        className={`${styles.heroArt} ${page.hint}`}
                        aria-label={t("home.heroOpen", {
                            title: books[heroBookId].title,
                        })}
                        onClick={next}
                    >
                        <SceneArt scene="storeHero" />
                    </button>
                </section>

                <Rail title={t("home.picks")} ids={picks} />
                <Rail title={t("home.bestsellers")} ids={bestsellers} ranked />

                <section className={styles.newsletter}>
                    <h2 className={styles.newsletterTitle}>
                        {t("home.newsletterTitle")}
                    </h2>
                    <p className={styles.newsletterText}>
                        {t("home.newsletterText")}
                    </p>
                    <span className={styles.input}>
                        {t("home.newsletterEmail")}
                    </span>
                    <span className={page.button({})}>
                        {t("home.newsletterCta")}
                    </span>
                </section>

                <footer className={styles.footer}>
                    <span className={styles.footerLogo}>
                        <LisezLogo tone="paper" variant="wordmark" />
                    </span>
                    <nav className={styles.footerLinks}>
                        {FOOTER_LINKS.map((key) => (
                            <span key={key}>{t(key)}</span>
                        ))}
                    </nav>
                    <p className={styles.footerPrice}>{t("footer.price")}</p>
                    <p className={styles.copyright}>{t("footer.copyright")}</p>
                </footer>
            </div>
        </div>
    );
}
