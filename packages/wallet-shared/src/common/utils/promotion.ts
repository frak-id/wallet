/** Promotions are scheduled in Paris time, so every device shows the same day. */
export function formatPromotionEnd(endsAt: string, locale: string): string {
    return new Date(endsAt).toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        timeZone: "Europe/Paris",
    });
}

/** Christmas promotions get their own title instead of the backend name. */
export function isChristmasPromotion(code: string): boolean {
    return code.startsWith("CHRISTMAS");
}
