import { Badge } from "@frak-labs/design-system/components/Badge";
import { Text } from "@frak-labs/design-system/components/Text";
import { CircleCheckIcon } from "@frak-labs/design-system/icons";
import { BookCover } from "@/art";
import { type Book, heroBookId } from "@/data/books";
import { useT } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import { TapHalo } from "../components/TapHalo";
import { walletMessages } from "../messages";
import * as styles from "./bookExplorer.css";

/** A book of the sub-explorer: cover, title, author, what Camille earns and what her friend gets. */
export function BookCard({
    book,
    onOpen,
}: {
    book: Book;
    /** Set on the card the story opens: it also gets a halo. */
    onOpen?: () => void;
}) {
    const t = useT(walletMessages);
    const money = useFormatMoney();
    return (
        <TapHalo active={!!onOpen} shape="card">
            <button
                type="button"
                className={styles.card}
                disabled={!onOpen}
                onClick={onOpen}
            >
                <span className={styles.coverFrame}>
                    <BookCover bookId={book.id} variant="flat" />
                    {book.id === heroBookId && (
                        <span className={styles.sharedChip}>
                            <CircleCheckIcon width={12} height={12} />
                            {t("books.shared")}
                        </span>
                    )}
                </span>
                <Text
                    as="span"
                    variant="bodySmall"
                    weight="semiBold"
                    className={styles.title}
                >
                    {book.title}
                </Text>
                <Text as="span" variant="caption" color="secondary">
                    {book.author}
                </Text>
                <span className={styles.rewardRow}>
                    <Badge variant="success" size="small">
                        {t("books.reward", {
                            amount: money(book.referrerReward, "reward"),
                        })}
                    </Badge>
                    <Text as="span" variant="caption" color="secondary">
                        {t("books.friend", {
                            amount: money(book.refereeReward, "reward"),
                        })}
                    </Text>
                </span>
            </button>
        </TapHalo>
    );
}
