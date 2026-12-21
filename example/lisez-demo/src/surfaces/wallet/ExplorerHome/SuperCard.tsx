import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { BookCover, LisezLogo } from "@/art";
import { type BookId, bestsellers, maxReferrerReward } from "@/data/books";
import { useT } from "@/i18n";
import { useFormatMoney } from "@/i18n/format";
import { TapHalo } from "../components/TapHalo";
import { walletMessages } from "../messages";
import * as styles from "./explorerHome.css";
import { LogoSlot } from "./LogoSlot";

/** The covers fanned in the hero, the first best-seller in front. */
const FAN: readonly BookId[] = [
    "pensionItalie",
    "queLaMort",
    "routeDuDiable",
    "ombresDuMonde",
    "commentTeDire",
];
const FAN_STEP_DEG = 11;

/** The lisez.com "Livres" card: bigger than a merchant card, with a fan of best-sellers as hero. */
export function BooksSuperCard({ onOpen }: { onOpen: () => void }) {
    const t = useT(walletMessages);
    const money = useFormatMoney();
    const middle = (FAN.length - 1) / 2;
    return (
        <button type="button" className={styles.superCard} onClick={onOpen}>
            <span className={styles.hero}>
                <span className={styles.superHero}>
                    <span className={styles.fan}>
                        {FAN.map((bookId, index) => (
                            <span
                                key={bookId}
                                className={styles.fanCover}
                                style={{
                                    zIndex:
                                        FAN.length - Math.abs(index - middle),
                                    transform: `rotate(${(index - middle) * FAN_STEP_DEG}deg)`,
                                }}
                            >
                                <BookCover bookId={bookId} variant="flat" />
                            </span>
                        ))}
                    </span>
                </span>
                <LogoSlot size={56}>
                    <LisezLogo variant="monogram" />
                </LogoSlot>
            </span>
            <span className={styles.superBody}>
                <Stack space="xxs">
                    <Text as="span" variant="heading2" weight="semiBold">
                        {t("explorer.books.title")}
                    </Text>
                    <Text as="span" variant="bodySmall" color="secondary">
                        {t("explorer.books.subtitle", {
                            count: bestsellers.length,
                        })}
                    </Text>
                    <Text
                        as="span"
                        variant="bodySmall"
                        weight="medium"
                        color="success"
                    >
                        {t("explorer.books.reward", {
                            amount: money(maxReferrerReward, "reward"),
                        })}
                    </Text>
                </Stack>
                <TapHalo active>
                    <span className={styles.cta}>
                        {t("explorer.books.cta")}
                        <span aria-hidden="true">→</span>
                    </span>
                </TapHalo>
            </span>
        </button>
    );
}
