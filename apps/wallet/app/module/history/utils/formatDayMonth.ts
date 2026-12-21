/** "12 March", or "12 March 2025" when the date is not in the current year. */
export function formatDayMonth(
    timestamp: number,
    locale: string,
    now = Date.now()
): string {
    const date = new Date(timestamp);
    const sameYear = date.getFullYear() === new Date(now).getFullYear();
    return date.toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        year: sameYear ? undefined : "numeric",
    });
}
