import { Button } from "@frak-labs/design-system/components/Button";
import { Card } from "@frak-labs/design-system/components/Card";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import {
    CircleCheckIcon,
    GiftIcon,
    ShareIcon,
} from "@frak-labs/design-system/icons";
import type { ReactNode } from "react";
import { useState } from "react";
import { BookCover } from "@/art";
import { books } from "@/data/books";
import { campaign } from "@/data/rewards";
import { useLang, useT } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import type { BookDetailProps } from "@/surfaces/contracts";
import { BookExplorerScreen } from "../BookExplorer";
import { BottomSheet } from "../components/BottomSheet";
import { walletMessages } from "../messages";
import * as styles from "./bookDetail.css";

function ClockIcon() {
    return (
        <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
        </svg>
    );
}

function RewardLine({ icon, label }: { icon: ReactNode; label: string }) {
    return (
        <li className={styles.rewardRow}>
            <span className={styles.rewardIcon}>{icon}</span>
            <Text as="span" variant="bodySmall" weight="medium">
                {label}
            </Text>
        </li>
    );
}

/** One book's referral sheet over the inert sub-explorer, as `ExplorerDetail` lays it out. */
export function BookDetail({ bookId }: BookDetailProps) {
    const t = useT(walletMessages);
    const lang = useLang();
    const money = useFormatMoney();
    const [shared, setShared] = useState(false);
    const book = books[bookId];

    return (
        <>
            <BookExplorerScreen inert />
            <BottomSheet open look="detail" label={book.title}>
                <div className={styles.scroller}>
                    <Stack space="m" paddingY="s">
                        <div className={styles.identity}>
                            <span className={styles.cover}>
                                <BookCover bookId={bookId} variant="flat" />
                            </span>
                            <Stack space="xxs">
                                <Text
                                    as="h2"
                                    variant="heading2"
                                    className={styles.title}
                                >
                                    {book.title}
                                </Text>
                                <Text color="secondary">{book.author}</Text>
                                <Text variant="caption" color="secondary">
                                    {`${book.imprint} · ${t(`book.format.${book.format}`)}`}
                                </Text>
                                <Text variant="body" weight="semiBold">
                                    {money(book.price)}
                                </Text>
                            </Stack>
                        </div>
                        <Card>
                            <ul className={styles.rewardRows}>
                                <RewardLine
                                    icon={<ShareIcon width={16} height={16} />}
                                    label={t("book.reward.you", {
                                        amount: money(
                                            book.referrerReward,
                                            "reward"
                                        ),
                                    })}
                                />
                                <RewardLine
                                    icon={<GiftIcon width={16} height={16} />}
                                    label={t("book.reward.friend", {
                                        amount: money(
                                            book.refereeReward,
                                            "reward"
                                        ),
                                    })}
                                />
                                <RewardLine
                                    icon={<ClockIcon />}
                                    label={t("book.reward.validation", {
                                        days: campaign.validationDays,
                                    })}
                                />
                            </ul>
                        </Card>
                        <Stack space="xs">
                            <Text variant="body" weight="semiBold" as="h3">
                                {t("book.summary")}
                            </Text>
                            <Text variant="bodySmall" color="secondary">
                                {book.summary[lang]}
                            </Text>
                        </Stack>
                    </Stack>
                </div>
                <div className={styles.footer}>
                    <Button
                        icon={
                            shared ? (
                                <CircleCheckIcon width={20} height={20} />
                            ) : (
                                <ShareIcon width={20} height={20} />
                            )
                        }
                        onClick={() => setShared(true)}
                    >
                        {t(shared ? "book.shared" : "book.share")}
                    </Button>
                </div>
            </BottomSheet>
        </>
    );
}
