import { useDemoNav } from "@/core/store";
import { books, heroBookId } from "@/data/books";
import { orderTotal, refereeOrder } from "@/data/merchant";
import { fullName, personas } from "@/data/personas";
import { useFormatMoney } from "@/i18n/format";
import type { ThankYouPageProps } from "@/surfaces/contracts";
import * as checkout from "../components/checkout.css";
import { FrakPostPurchaseCard } from "../components/FrakPostPurchaseCard";
import { useMerchantT } from "../components/format";
import { CheckIcon } from "../components/icons";
import { LisezHeader } from "../components/LisezHeader";
import { OrderSummary } from "../components/OrderSummary";
import * as page from "../components/page.css";
import * as styles from "./thankYouPage.css";

export function ThankYouPage({ persona: personaId }: ThankYouPageProps) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const { next } = useDemoNav();
    const persona = personas[personaId];

    return (
        <div className={page.screen}>
            <div className={page.scroll}>
                <LisezHeader search={false} />
                <div className={checkout.main}>
                    <div className={styles.head}>
                        <span className={styles.headCheck}>
                            <CheckIcon size={26} strokeWidth={2} />
                        </span>
                        <h1 className={checkout.title}>
                            {t("thankYou.title")}
                        </h1>
                        <span>
                            {t("thankYou.thanks", { name: persona.firstName })}
                        </span>
                        <span className={styles.orderNumber}>
                            {t("thankYou.orderNumber", {
                                number: refereeOrder.number,
                            })}
                        </span>
                        <span className={checkout.small}>
                            {t("thankYou.confirmedBody", {
                                email: persona.email,
                            })}
                        </span>
                    </div>

                    <FrakPostPurchaseCard
                        reward={books[heroBookId].refereeReward}
                        onAction={next}
                    />

                    <section className={checkout.box}>
                        <div className={styles.info}>
                            <span className={styles.infoLabel}>
                                {t("thankYou.address")}
                            </span>
                            <span>{fullName(persona)}</span>
                            <span>{persona.address.line}</span>
                            <span>{persona.address.city}</span>
                        </div>
                        <div className={styles.info}>
                            <span className={styles.infoLabel}>
                                {t("thankYou.method")}
                            </span>
                            <span>{t("thankYou.methodValue")}</span>
                        </div>
                        <div className={styles.info}>
                            <span className={styles.infoLabel}>
                                {t("thankYou.payment")}
                            </span>
                            <span>
                                {t("thankYou.paymentValue", {
                                    brand: persona.card.brand,
                                    last4: persona.card.last4,
                                })}
                                {" — "}
                                {money(orderTotal(refereeOrder))}
                            </span>
                        </div>
                    </section>

                    <section className={checkout.box}>
                        <h2 className={checkout.sectionTitle}>
                            {t("thankYou.summary")}
                        </h2>
                        <OrderSummary order={refereeOrder} />
                    </section>

                    <span className={page.button({ tone: "outline" })}>
                        {t("thankYou.continue")}
                    </span>
                </div>
            </div>
        </div>
    );
}
