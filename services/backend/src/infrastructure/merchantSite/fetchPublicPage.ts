import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const CHECK_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const USER_AGENT =
    "Mozilla/5.0 (compatible; FrakSdkCheck/1.0; +https://frak.id) AppleWebKit/537.36 Chrome/120 Safari/537.36";

const PRIVATE_SUFFIXES = [
    "local",
    "localhost",
    "localdomain",
    "internal",
    "svc",
    "lan",
    "intranet",
    "corp",
    "home.arpa",
];

type HomepageRequest = {
    headers: Record<string, string>;
    redirect: "manual";
    signal: AbortSignal;
};

type HomepageFetch = (url: string, init: HomepageRequest) => Promise<Response>;

type HostAddresses = (host: string) => Promise<string[]>;

const resolveAddresses: HostAddresses = async (host) =>
    (await lookup(host, { all: true })).map(({ address }) => address);

function isPrivateIpv4(address: string): boolean {
    const [a = 0, b = 0, c = 0] = address.split(".").map(Number);
    return (
        a === 0 ||
        a === 10 ||
        a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 0 && c === 0) ||
        (a === 192 && b === 168) ||
        (a === 198 && (b === 18 || b === 19))
    );
}

/** Loopback, mapped and NAT64 ranges all start below `0x100`, so one prefix test covers them. */
function isPrivateIpv6(address: string): boolean {
    const first = Number.parseInt(address.split(":")[0] || "0", 16);
    return (
        first < 0x100 ||
        (first & 0xfe00) === 0xfc00 ||
        (first & 0xffc0) === 0xfe80 ||
        first >= 0xff00
    );
}

function isPrivateAddress(address: string): boolean {
    return isIP(address) === 4
        ? isPrivateIpv4(address)
        : isPrivateIpv6(address);
}

function isPublicHostname(hostname: string): boolean {
    const host = hostname.toLowerCase().replace(/\.$/, "");
    if (!host.includes(".") || isIP(host.replace(/^\[|\]$/g, "")) !== 0) {
        return false;
    }
    return !PRIVATE_SUFFIXES.some((suffix) => host.endsWith(`.${suffix}`));
}

function parseAllowedUrl(candidate: string, base?: string): URL | null {
    try {
        const url = new URL(candidate, base);
        const allowed =
            (url.protocol === "https:" || url.protocol === "http:") &&
            url.port === "" &&
            isPublicHostname(url.hostname);
        return allowed ? url : null;
    } catch {
        return null;
    }
}

function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
    signal.throwIfAborted();
    return Promise.race([
        work,
        new Promise<never>((_, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), {
                once: true,
            });
        }),
    ]);
}

async function resolvesToPublicAddresses(
    host: string,
    addresses: HostAddresses,
    signal: AbortSignal
): Promise<boolean> {
    const resolved = await abortable(addresses(host), signal);
    return resolved.length > 0 && !resolved.some(isPrivateAddress);
}

async function readCapped(response: Response): Promise<string> {
    const reader = response.body?.getReader();
    if (!reader) return "";
    const decoder = new TextDecoder();
    let text = "";
    let received = 0;
    while (received < MAX_BODY_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value.subarray(0, MAX_BODY_BYTES - received), {
            stream: true,
        });
        received += value.byteLength;
    }
    await reader.cancel();
    return text;
}

export type PublicPageDeps = {
    fetchPage?: HomepageFetch;
    addresses?: HostAddresses;
    timeoutMs?: number;
};

export async function fetchPublicPage(
    start: string,
    {
        fetchPage = fetch,
        addresses = resolveAddresses,
        timeoutMs = CHECK_TIMEOUT_MS,
    }: PublicPageDeps = {}
): Promise<string | null> {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
        let url = parseAllowedUrl(start);
        for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
            if (
                !(await resolvesToPublicAddresses(
                    url.hostname,
                    addresses,
                    signal
                ))
            ) {
                return null;
            }
            const response = await fetchPage(url.href, {
                headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
                redirect: "manual",
                signal,
            });
            const location = response.headers.get("location");
            if (response.status >= 300 && response.status < 400 && location) {
                await response.body?.cancel();
                url = parseAllowedUrl(location, url.href);
                continue;
            }
            if (!response.ok) {
                await response.body?.cancel();
                return null;
            }
            return await readCapped(response);
        }
        return null;
    } catch {
        return null;
    }
}
