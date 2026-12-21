import { Stack } from "@frak-labs/design-system/components/Stack";
import { ArrowLeftIcon } from "@frak-labs/design-system/icons";
import { useState } from "react";
import { LisezLogo } from "@/art";
import { useDemoNav } from "@/core/store";
import { type Book, bestsellers, books, explorerPickId } from "@/data/books";
import { useT } from "@/i18n";
import type { BookExplorerProps } from "@/surfaces/contracts";
import { walletMessages } from "../messages";
import { BottomTabBar } from "../WalletHome/BottomTabBar";
import * as screen from "../WalletHome/walletHome.css";
import { BookCard } from "./BookCard";
import * as styles from "./bookExplorer.css";

const FILTERS = {
    all: () => true,
    thriller: (book: Book) => book.genre === "thriller",
    novel: (book: Book) => book.genre === "novel",
    poche: (book: Book) => book.format === "poche",
} as const;

type Filter = keyof typeof FILTERS;

const FILTER_KEYS = Object.keys(FILTERS) as Filter[];

/** The books sub-explorer; `inert` draws it as a static backdrop under a sheet. */
export function BookExplorerScreen({ inert = false }: { inert?: boolean }) {
    const t = useT(walletMessages);
    const { next, prev } = useDemoNav();
    const [filter, setFilter] = useState<Filter>("all");
    const shown = bestsellers
        .map((id) => books[id])
        .filter((book) => FILTERS[filter](book));

    return (
        <div
            className={`${screen.screen} ${inert ? styles.inert : ""}`}
            aria-hidden={inert}
        >
            <div className={screen.scroller}>
                <Stack space="m">
                    <button
                        type="button"
                        className={styles.back}
                        onClick={prev}
                    >
                        <ArrowLeftIcon width={20} height={20} />
                        {t("books.back")}
                    </button>
                    <header className={styles.brandHeader}>
                        <span className={styles.wordmark}>
                            <LisezLogo variant="wordmark" tone="paper" />
                        </span>
                        <p className={styles.pitch}>{t("books.pitch")}</p>
                    </header>
                    <div className={styles.chips}>
                        {FILTER_KEYS.map((key) => (
                            <button
                                type="button"
                                key={key}
                                className={styles.chip({
                                    active: key === filter,
                                })}
                                onClick={() => setFilter(key)}
                            >
                                {t(`books.filter.${key}`)}
                            </button>
                        ))}
                    </div>
                    <ul className={styles.grid}>
                        {shown.map((book) => (
                            <li key={book.id} className={styles.item}>
                                <BookCard
                                    book={book}
                                    onOpen={
                                        book.id === explorerPickId && !inert
                                            ? next
                                            : undefined
                                    }
                                />
                            </li>
                        ))}
                    </ul>
                </Stack>
            </div>
            <span className={screen.statusBarScrim} aria-hidden="true" />
            <BottomTabBar active="explorer" />
        </div>
    );
}

export function BookExplorer(_props: BookExplorerProps) {
    return <BookExplorerScreen />;
}
