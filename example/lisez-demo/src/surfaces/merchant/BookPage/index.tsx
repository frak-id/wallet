import { useEffect, useId, useRef, useState } from "react";
import { BookCover } from "@/art";
import { useDemoNav } from "@/core/store";
import { bestsellers, books } from "@/data/books";
import { useLang } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import type { BookPageProps } from "@/surfaces/contracts";
import { ApplePayButton } from "../components/ApplePayButton";
import { FrakReferralBanner } from "../components/FrakReferralBanner";
import { FrakShareBlock, FrakShareCompact } from "../components/FrakShare";
import {
    formatPublished,
    useFormatNumber,
    useMerchantT,
} from "../components/format";
import {
    AudioBookIcon,
    BasketIcon,
    BookIcon,
    BookmarkIcon,
    EbookIcon,
    StarIcon,
} from "../components/icons";
import { LisezHeader } from "../components/LisezHeader";
import * as page from "../components/page.css";
import * as styles from "./bookPage.css";

function Sticker({ label }: { label: string }) {
    const pathId = `sticker-${useId().replace(/:/g, "")}`;
    return (
        <svg
            className={styles.sticker}
            viewBox="0 0 80 80"
            role="img"
            aria-label={label}
        >
            <title>{label}</title>
            <circle cx="40" cy="40" r="40" fill="#f2bd3e" />
            <path
                id={pathId}
                d="M40 40m-29 0a29 29 0 1 1 58 0a29 29 0 1 1-58 0"
                fill="none"
            />
            <text
                fontSize="9.5"
                fontWeight="600"
                fill="#a9100d"
                letterSpacing="0.6"
            >
                <textPath href={`#${pathId}`} startOffset="2%">
                    {label}
                </textPath>
            </text>
            <g transform="translate(26 26)" color="#a9100d">
                <BasketIcon size={28} />
            </g>
        </svg>
    );
}

export function BookPage({ bookId, variant }: BookPageProps) {
    const t = useMerchantT();
    const lang = useLang();
    const money = useFormatMoney();
    const formatNumber = useFormatNumber();
    const { next } = useDemoNav();
    const book = books[bookId];
    const [expanded, setExpanded] = useState(false);
    const referred = variant === "referred";
    const shared = variant === "shared";
    const formatLabel = t(`book.format.${book.format}`);
    const scrollRef = useRef<HTMLDivElement>(null);
    const shareRef = useRef<HTMLDivElement>(null);

    // Title and cover first, then the page slides up to bring the share block above the price bar.
    useEffect(() => {
        if (referred) return;
        const timer = setTimeout(() => {
            const scroller = scrollRef.current;
            const block = shareRef.current;
            if (!scroller || !block) return;
            const gap =
                block.getBoundingClientRect().bottom -
                scroller.getBoundingClientRect().bottom +
                12;
            if (gap > 0) {
                scroller.scrollBy({ top: gap, behavior: "smooth" });
            }
        }, 800);
        return () => clearTimeout(timer);
    }, [referred, variant]);

    return (
        <div className={page.screen}>
            <div ref={scrollRef} className={page.scroll}>
                <LisezHeader />
                {referred && <FrakReferralBanner bookId={bookId} />}

                <nav className={styles.crumbs}>
                    <span>{t("book.crumb.home")}</span>
                    <span className={styles.crumb}>
                        {t("book.crumb.books")}
                    </span>
                    <span className={styles.crumb}>{book.imprint}</span>
                    <span className={styles.crumbLast}>{book.title}</span>
                </nav>

                <div className={styles.intro}>
                    <h1 className={styles.title}>{book.title}</h1>
                    <span className={styles.chip}>{formatLabel}</span>
                </div>

                <div className={styles.stage}>
                    <svg
                        className={styles.swoosh}
                        viewBox="0 0 120 200"
                        fill="none"
                        aria-hidden="true"
                    >
                        <path
                            d="M0 8C50 0 110 18 60 60C10 100-6 150 50 190"
                            stroke="#a9100d"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                        />
                    </svg>
                    <div className={styles.cover}>
                        <BookCover bookId={bookId} variant="standing" />
                    </div>
                    {bestsellers.includes(bookId) && (
                        <Sticker label={t("book.bestseller")} />
                    )}
                </div>

                <div ref={shareRef} className={styles.actionRow}>
                    <span className={styles.favorites}>
                        <StarIcon size={26} className={styles.favoritesIcon} />
                        {t("book.favorites")}
                    </span>
                    {!referred && (
                        <FrakShareBlock
                            shared={shared}
                            reward={book.referrerReward}
                            onAction={next}
                        />
                    )}
                </div>

                <div className={styles.meta}>
                    <span className={styles.imprint}>{book.imprint}</span>
                    <span className={styles.author}>{book.author}</span>
                    <span className={styles.reacted}>
                        {t("book.reacted", {
                            count: formatNumber(book.reactions),
                        })}
                    </span>
                    <span>
                        {t("book.published", {
                            date: formatPublished(book.published),
                        })}
                    </span>
                    {book.badge && (
                        <span className={styles.prize}>
                            <StarIcon size={16} />
                            {book.badge[lang]}
                        </span>
                    )}
                </div>

                <div className={styles.summaryBlock}>
                    <p
                        className={
                            expanded ? styles.summaryOpen : styles.summary
                        }
                    >
                        {book.summary[lang]}
                    </p>
                    <button
                        type="button"
                        className={page.linkButton}
                        onClick={() => setExpanded((value) => !value)}
                    >
                        {t(expanded ? "book.seeLess" : "book.seeMore")}
                    </button>
                </div>

                <section className={styles.formats}>
                    <div className={styles.format({ selected: true })}>
                        <BookIcon size={34} className={styles.formatIcon} />
                        <span className={styles.formatText}>
                            <span>{formatLabel}</span>
                            <span className={styles.formatPrice}>
                                {money(book.price)}
                            </span>
                        </span>
                        <BookmarkIcon size={18} className={styles.bookmark} />
                    </div>
                    {book.ebookPrice !== undefined && (
                        <div className={styles.format({ selected: false })}>
                            <EbookIcon
                                size={34}
                                className={styles.formatIcon}
                            />
                            <span className={styles.formatText}>
                                <span>{t("book.ebook")}</span>
                                <span className={styles.formatPrice}>
                                    {money(book.ebookPrice)}
                                </span>
                            </span>
                        </div>
                    )}
                    <div className={styles.format({ selected: false })}>
                        <AudioBookIcon
                            size={34}
                            className={styles.formatIcon}
                        />
                        <span className={styles.formatText}>
                            <span>{t("book.audio")}</span>
                        </span>
                    </div>

                    {referred && <ApplePayButton label="buy" onClick={next} />}
                    <button
                        type="button"
                        className={page.button({ tone: "solid" })}
                        onClick={referred ? next : undefined}
                    >
                        {t("book.buy")}
                    </button>
                    <span className={page.button({ tone: "outline" })}>
                        {t("book.partners")}
                    </span>
                    {!referred && (
                        <FrakShareCompact
                            shared={shared}
                            reward={book.referrerReward}
                            onAction={next}
                        />
                    )}
                </section>

                <section className={styles.tech}>
                    <h2 className={styles.techTitle}>{t("book.tech")}</h2>
                    <dl className={styles.techList}>
                        <div className={styles.techRow}>
                            <dt className={styles.techLabel}>
                                {t("book.tech.genres")}
                            </dt>
                            <dd className={styles.techValue}>
                                {t(`book.genre.${book.genre}`)}
                            </dd>
                        </div>
                        {book.ean && (
                            <div className={styles.techRow}>
                                <dt className={styles.techLabel}>
                                    {t("book.tech.ean")}
                                </dt>
                                <dd className={styles.techValue}>{book.ean}</dd>
                            </div>
                        )}
                        <div className={styles.techRow}>
                            <dt className={styles.techLabel}>
                                {t("book.tech.format")}
                            </dt>
                            <dd className={styles.techValue}>{formatLabel}</dd>
                        </div>
                        {book.pages !== undefined && (
                            <div className={styles.techRow}>
                                <dt className={styles.techLabel}>
                                    {t("book.tech.pages")}
                                </dt>
                                <dd className={styles.techValue}>
                                    {book.pages}
                                </dd>
                            </div>
                        )}
                    </dl>
                </section>
            </div>

            <div className={styles.bar}>
                <span className={styles.barInfo}>
                    <span className={styles.barPrice}>{money(book.price)}</span>
                    <span className={styles.barFormat}>{formatLabel}</span>
                    {book.pages !== undefined && (
                        <span>{t("book.pages", { count: book.pages })}</span>
                    )}
                </span>
                {referred ? (
                    <span className={styles.barButton}>
                        <ApplePayButton
                            label="buy"
                            size="compact"
                            className={page.hint}
                            onClick={next}
                        />
                    </span>
                ) : (
                    <span className={styles.barButton}>
                        <span className={page.button({ size: "small" })}>
                            {t("book.buy")}
                        </span>
                    </span>
                )}
            </div>
        </div>
    );
}
