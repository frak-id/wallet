function bareHost(host: string): string {
    return host.toLowerCase().replace(/^www\./, "");
}

export function isMerchantOrigin(
    origin: string | null,
    allowedDomains: readonly string[]
): boolean {
    if (!origin) return false;
    let url: URL;
    try {
        url = new URL(origin);
    } catch {
        return false;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    const host = bareHost(url.hostname);
    return allowedDomains.some((domain) => bareHost(domain) === host);
}
