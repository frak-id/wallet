import { AnimatePresence } from "motion/react";
import { useEffect, useState } from "react";
import { useDemoNav } from "@/core/store";
import { orderTotal, refereeOrder } from "@/data/merchant";
import { personas } from "@/data/personas";
import { useFormatMoney } from "@/i18n/format";
import { DeviceOverlay } from "@/shell/DeviceOverlay";
import type { CheckoutPageProps } from "@/surfaces/contracts";
import { ApplePayButton, ApplePayMark } from "../components/ApplePayButton";
import { ApplePaySheet } from "../components/ApplePaySheet";
import * as checkout from "../components/checkout.css";
import { useMerchantT } from "../components/format";
import { LisezHeader } from "../components/LisezHeader";
import { OrderSummary } from "../components/OrderSummary";
import * as page from "../components/page.css";
import * as styles from "./checkoutPage.css";

/** Lets the page land before the express sheet springs over it. */
const EXPRESS_OPEN_DELAY_MS = 350;

function Field({ label, value }: { label: string; value: string }) {
    return (
        <span className={styles.field}>
            <span className={styles.fieldLabel}>{label}</span>
            <span className={styles.fieldValue}>{value}</span>
        </span>
    );
}

export function CheckoutPage({
    persona: personaId,
    express,
}: CheckoutPageProps) {
    const t = useMerchantT();
    const money = useFormatMoney();
    const { next } = useDemoNav();
    const persona = personas[personaId];
    const total = orderTotal(refereeOrder);
    const [sheetOpen, setSheetOpen] = useState(false);
    const openSheet = () => setSheetOpen(true);

    useEffect(() => {
        if (!express) return;
        const timer = setTimeout(
            () => setSheetOpen(true),
            EXPRESS_OPEN_DELAY_MS
        );
        return () => clearTimeout(timer);
    }, [express]);

    const [postalCode = "", ...cityParts] = persona.address.city.split(" ");

    return (
        <div className={page.screen}>
            <div className={page.scroll}>
                <LisezHeader search={false} />
                <div className={checkout.main}>
                    <h1 className={checkout.title}>{t("checkout.title")}</h1>

                    <section className={checkout.box}>
                        <span className={styles.expressLabel}>
                            {t("checkout.express")}
                        </span>
                        <ApplePayButton
                            size="compact"
                            className={page.hint}
                            onClick={openSheet}
                        />
                        <span className={styles.divider}>
                            {t("checkout.or")}
                        </span>
                    </section>

                    <section className={checkout.box}>
                        <h2 className={checkout.sectionTitle}>
                            {t("checkout.order")}
                        </h2>
                        <OrderSummary order={refereeOrder} />
                    </section>

                    <section className={checkout.box}>
                        <h2 className={checkout.sectionTitle}>
                            {t("checkout.delivery")}
                        </h2>
                        <div className={styles.fields}>
                            <Field
                                label={t("checkout.email")}
                                value={persona.email}
                            />
                            <span className={styles.fieldRow}>
                                <Field
                                    label={t("checkout.firstName")}
                                    value={persona.firstName}
                                />
                                <Field
                                    label={t("checkout.lastName")}
                                    value={persona.lastName}
                                />
                            </span>
                            <Field
                                label={t("checkout.address")}
                                value={persona.address.line}
                            />
                            <span className={styles.fieldRow}>
                                <Field
                                    label={t("checkout.postalCode")}
                                    value={postalCode}
                                />
                                <Field
                                    label={t("checkout.city")}
                                    value={cityParts.join(" ")}
                                />
                            </span>
                            <Field
                                label={t("checkout.phone")}
                                value={persona.phone}
                            />
                        </div>
                    </section>

                    <section className={checkout.box}>
                        <h2 className={checkout.sectionTitle}>
                            {t("checkout.shippingMethod")}
                        </h2>
                        <div className={styles.option({ selected: true })}>
                            <span
                                className={styles.radio({ selected: true })}
                            />
                            <span className={styles.optionText}>
                                <span>{t("checkout.colissimo")}</span>
                                <span className={checkout.small}>
                                    {t("checkout.colissimoDelay")}
                                </span>
                            </span>
                            <span className={styles.optionStrong}>
                                {money(refereeOrder.shipping)}
                            </span>
                        </div>
                    </section>

                    <section className={checkout.box}>
                        <h2 className={checkout.sectionTitle}>
                            {t("checkout.payment")}
                        </h2>
                        <p className={styles.note}>
                            {t("checkout.paymentSecure")}
                        </p>
                        <div className={styles.option({ selected: false })}>
                            <span
                                className={styles.radio({ selected: false })}
                            />
                            <span className={styles.optionText}>
                                {t("checkout.card")}
                            </span>
                            <span className={styles.cardLogos}>
                                <span className={styles.cardLogo}>VISA</span>
                                <span className={styles.cardLogo}>MC</span>
                                <span className={styles.cardLogo}>CB</span>
                            </span>
                        </div>
                        <div className={styles.option({ selected: true })}>
                            <span
                                className={styles.radio({ selected: true })}
                            />
                            <span className={styles.optionText}>
                                <ApplePayMark size={16} />
                                <span className={checkout.small}>
                                    {t("checkout.applePayNote")}
                                </span>
                            </span>
                        </div>
                        <ApplePayButton label="pay" onClick={openSheet} />
                    </section>
                </div>
            </div>

            <DeviceOverlay>
                <AnimatePresence>
                    {sheetOpen && (
                        <ApplePaySheet
                            key="apple-pay"
                            persona={personaId}
                            total={total}
                            onComplete={next}
                        />
                    )}
                </AnimatePresence>
            </DeviceOverlay>
        </div>
    );
}
