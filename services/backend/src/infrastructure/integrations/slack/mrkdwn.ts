/** Slack mrkdwn control characters. */
export function escapeMrkdwn(value: string): string {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
}

export function field(label: string, value: string) {
    return { type: "mrkdwn", text: `*${label}*\n${value}` };
}

/** Rendered in the reader's timezone, with the ISO string as the fallback text. */
export function slackDate(date: Date): string {
    const unix = Math.floor(date.getTime() / 1000);
    return `<!date^${unix}^{date_short_pretty} at {time}|${date.toISOString()}>`;
}
