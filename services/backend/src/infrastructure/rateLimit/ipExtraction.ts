type HeadersLike = Record<string, string | undefined> | Headers;

function getHeaderValue(
    headers: HeadersLike,
    name: string
): string | undefined | null {
    if (headers instanceof Headers) {
        return headers.get(name);
    }
    return headers[name];
}

/**
 * How many entries at the *right* end of `x-forwarded-for` to skip before
 * reaching the real client IP.
 *
 * Topology: internet -> GCP L4 passthrough LB (`externalTrafficPolicy: Local`)
 * -> Envoy Gateway (`numTrustedHops: 0`, appends the peer IP) -> this pod: one
 * trusted hop. No vendor edge sits in front, so `cf-connecting-ip`,
 * `true-client-ip`, ... are attacker-controlled here and must not be trusted.
 */
function getTrustedProxyHops(): number {
    const raw = Number.parseInt(
        process.env.RATE_LIMIT_TRUSTED_PROXY_HOPS ?? "1",
        10
    );
    return Number.isFinite(raw) && raw >= 0 ? raw : 1;
}

/**
 * Extract the client IP from `x-forwarded-for`, anchored from the right:
 * each trusted proxy appends the address it received the request from, so
 * skipping `TRUSTED_PROXY_HOPS` entries from the right lands on the address
 * seen by the first trusted proxy. Everything left of that is
 * attacker-controlled and must never be trusted.
 */
function extractFromForwardedFor(value: string): string | null {
    const ips = value
        .split(",")
        .map((ip) => ip.trim())
        .filter(Boolean);
    if (ips.length === 0) return null;

    const index = ips.length - getTrustedProxyHops();
    if (index < 0) {
        // Fewer entries than expected trusted hops: fail safe, fall through
        // to server.requestIP() rather than trust the left-most entry.
        return null;
    }
    return ips[index] ?? null;
}

/**
 * Extract the client IP from a request.
 *
 * Resolution order:
 *  1. `x-forwarded-for`, anchored from the right, stripping
 *     `RATE_LIMIT_TRUSTED_PROXY_HOPS` trusted proxy entries (see above).
 *  2. Bun's native `server.requestIP()` (direct socket peer).
 *  3. Explicit `remoteAddress` fallback (e.g. WebSocket `ws.remoteAddress`).
 */
export function getClientIp({
    request,
    headers,
    server,
    remoteAddress,
}: {
    request?: Request;
    headers: HeadersLike;
    server?: {
        requestIP?: (req: Request) => { address: string } | null;
    } | null;
    remoteAddress?: string;
}): string | null {
    // A route's `headers` schema strips undeclared headers from Elysia's
    // `ctx.headers`, x-forwarded-for included: read the raw request first.
    const forwardedFor = getHeaderValue(
        request?.headers ?? headers,
        "x-forwarded-for"
    );
    if (forwardedFor) {
        const ip = extractFromForwardedFor(forwardedFor);
        if (ip) return ip;
    }

    if (request && server?.requestIP) {
        const socketAddress = server.requestIP(request);
        if (socketAddress) {
            return socketAddress.address;
        }
    }

    if (remoteAddress) {
        return remoteAddress;
    }

    return null;
}

/** `ipRateLimitKey` of the request's client IP, or `null` when none resolves. */
export function clientIpRateLimitKey(
    args: Parameters<typeof getClientIp>[0]
): string | null {
    const ip = getClientIp(args);
    return ip ? ipRateLimitKey(ip) : null;
}

/**
 * Rate-limit key for a client IP: an IPv4 address as is, an IPv6 address by
 * its /64 (one client typically owns a whole /64).
 */
export function ipRateLimitKey(ip: string): string {
    const host = ip.split("%")[0].toLowerCase();
    const mappedIpv4 = host.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mappedIpv4) return `ip:${mappedIpv4[1]}`;
    if (!host.includes(":")) return `ip:${host}`;

    const toGroups = (part: string) =>
        part
            ? part
                  .split(":")
                  .flatMap((g) => (g.includes(".") ? ["0", "0"] : [g]))
            : [];
    const [head = "", tail] = host.split("::");
    const headGroups = toGroups(head);
    const tailGroups = toGroups(tail ?? "");
    const groups =
        tail === undefined
            ? headGroups
            : [
                  ...headGroups,
                  ...Array<string>(
                      Math.max(0, 8 - headGroups.length - tailGroups.length)
                  ).fill("0"),
                  ...tailGroups,
              ];
    const prefix = groups
        .slice(0, 4)
        .map((g) => Number.parseInt(g, 16).toString(16))
        .join(":");
    return `ip6:${prefix}::/64`;
}
