import { BookCover } from "@/art";
import { books } from "@/data/books";
import { type Order, orderTotal } from "@/data/merchant";
import { useFormatMoney } from "@/i18n/format";
import * as checkout from "../checkout.css";
import { useMerchantT } from "../format";
import * as styles from "./orderSummary.css";

/** French print books carry 5.5 % VAT, included in the price. */
const VAT_RATE = 0.055;

/** Book lines (cover thumb with quantity badge) followed by the totals. */
export function OrderSummary({ order }: { order: Order }) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const total = orderTotal(order);
    const subtotal = total - order.shipping;
    const vat = Math.round((total - total / (1 + VAT_RATE)) * 100) / 100;

    return (
        <div className={styles.summary}>
            {order.lines.map((line) => {
                const book = books[line.bookId];
                return (
                    <div key={line.bookId} className={styles.line}>
                        <span className={styles.thumb}>
                            <BookCover bookId={line.bookId} variant="flat" />
                            <span className={styles.qty}>{line.quantity}</span>
                        </span>
                        <span className={styles.lineText}>
                            <span className={styles.lineTitle}>
                                {book.title}
                            </span>
                            <span className={checkout.small}>
                                {book.author}
                            </span>
                        </span>
                        <span>{money(book.price * line.quantity)}</span>
                    </div>
                );
            })}
            <div className={styles.totals}>
                <div className={styles.row}>
                    <span>{t("checkout.subtotal")}</span>
                    <span>{money(subtotal)}</span>
                </div>
                <div className={styles.row}>
                    <span>{t("checkout.shipping")}</span>
                    <span>{money(order.shipping)}</span>
                </div>
                <div className={styles.grandTotal}>
                    <span>{t("checkout.total")}</span>
                    <span>{money(total)}</span>
                </div>
                <span className={checkout.small}>
                    {t("checkout.taxes", { amount: money(vat) })}
                </span>
            </div>
        </div>
    );
}
