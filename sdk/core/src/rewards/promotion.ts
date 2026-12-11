/**
 * Last day of the promotion, in Paris time so every device shows the same day.
 * `endsAt` is exclusive (the backend ends it at `now >= endsAt`), so a midnight end is the day before.
 */
export function formatPromotionEnd(endsAt: string, locale: string): string {
    return new Date(Date.parse(endsAt) - 1).toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        timeZone: "Europe/Paris",
    });
}

/** Christmas promotions get their own title instead of the backend name. */
export function isChristmasPromotion(code: string): boolean {
    return code.startsWith("CHRISTMAS");
}
