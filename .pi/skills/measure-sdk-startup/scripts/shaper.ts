/**
 * A CONNECT proxy that shapes every tunnel through ONE shared link: bandwidth
 * per direction, RTT, and a TCP handshake per tunnel, with round-robin across
 * connections the way TCP flows share a bottleneck.
 */

import type { Socket } from "bun";

export type NetworkProfile = {
    downKbps: number;
    upKbps: number;
    rttMs: number;
};

// 0 kbps = unlimited. fast4g and slow4g are Chrome DevTools' and Lighthouse's presets.
export const NETWORKS: Record<string, NetworkProfile> = {
    fast: { downKbps: 0, upKbps: 0, rttMs: 20 },
    fast4g: { downKbps: 9000, upKbps: 1500, rttMs: 60 },
    slow4g: { downKbps: 1600, upKbps: 750, rttMs: 150 },
};

type Target = { hostname: string; port: number };
type SocketData = {
    pending: Uint8Array[];
    ended: boolean;
    peer?: Sock;
    host: string;
    head?: Uint8Array;
};
type Sock = Socket<SocketData>;
type Item = { data: Uint8Array | null; readyAt: number; host: string };

const MSS = 1460;
const BURST_MS = 20;

function writeOut(sock: Sock, data: Uint8Array) {
    if (sock.data.pending.length) {
        sock.data.pending.push(data);
        return;
    }
    const n = sock.write(data);
    if (n < data.length) sock.data.pending.push(data.subarray(Math.max(n, 0)));
}

function flush(sock: Sock) {
    while (sock.data.pending.length) {
        const data = sock.data.pending[0];
        const n = sock.write(data);
        if (n < data.length) {
            sock.data.pending[0] = data.subarray(Math.max(n, 0));
            return;
        }
        sock.data.pending.shift();
    }
    if (sock.data.ended) sock.end();
}

function endWhenFlushed(sock: Sock) {
    sock.data.ended = true;
    if (!sock.data.pending.length) sock.end();
}

function makeLink(
    rate: () => number,
    rtt: () => number,
    onBytes?: (host: string, bytes: number) => void
) {
    const flows = new Map<Sock, Item[]>();
    let budget = 0;
    let last = performance.now();
    let scheduled = false;

    const refill = (now: number) => {
        const bytesPerMs = rate() / 8;
        budget = bytesPerMs
            ? Math.min(
                  budget + (now - last) * bytesPerMs,
                  bytesPerMs * BURST_MS
              )
            : Number.POSITIVE_INFINITY;
        last = now;
    };

    // At most one MSS from one connection; returns the bytes sent.
    const sendOne = (sock: Sock, queue: Item[], now: number): number => {
        while (queue[0]?.data === null && queue[0].readyAt <= now) {
            endWhenFlushed(sock);
            queue.shift();
        }
        const item = queue[0];
        if (!item) {
            flows.delete(sock);
            return 0;
        }
        if (item.readyAt > now || item.data === null) return 0;
        const n = Math.min(item.data.length, MSS, Math.floor(budget));
        if (n <= 0) return 0;
        writeOut(sock, item.data.subarray(0, n));
        onBytes?.(item.host, n);
        budget -= n;
        if (n === item.data.length) queue.shift();
        else item.data = item.data.subarray(n);
        return n;
    };

    const schedule = (ms: number) => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(pump, ms);
    };

    function pump() {
        scheduled = false;
        const now = performance.now();
        refill(now);
        let sent = 1;
        while (sent > 0 && budget > 0) {
            sent = 0;
            for (const [sock, queue] of flows)
                sent += sendOne(sock, queue, now);
        }
        if (flows.size) schedule(2);
    }

    return (sock: Sock, data: Uint8Array | null, host: string) => {
        const queue = flows.get(sock) ?? [];
        flows.set(sock, queue);
        queue.push({ data, readyAt: performance.now() + rtt() / 2, host });
        schedule(0);
    };
}

/** `route` returns where a CONNECT host goes, or null to refuse it. */
export function startShapingProxy(options: {
    port: number;
    profile: () => NetworkProfile;
    route: (host: string, port: number) => Target | null;
    onDownBytes?: (host: string, bytes: number) => void;
}) {
    const rtt = () => options.profile().rttMs;
    const down = makeLink(
        () => options.profile().downKbps,
        rtt,
        options.onDownBytes
    );
    const up = makeLink(() => options.profile().upKbps, rtt);
    const encoder = new TextEncoder();

    return Bun.listen<SocketData>({
        hostname: "127.0.0.1",
        port: options.port,
        socket: {
            open(s) {
                s.data = { pending: [], ended: false, host: "" };
            },
            data(s, chunk) {
                const client = s;
                const bytes = new Uint8Array(chunk);
                if (s.data.peer) {
                    up(s.data.peer, bytes, s.data.host);
                    return;
                }
                if (s.data.host) return;
                const head = s.data.head
                    ? new Uint8Array([...s.data.head, ...bytes])
                    : bytes;
                const text = new TextDecoder().decode(head);
                if (!text.includes("\r\n\r\n")) {
                    s.data.head = head;
                    return;
                }
                const match = text.match(/^CONNECT ([^:\s]+):(\d+)/);
                const target =
                    match && options.route(match[1], Number(match[2]));
                if (!match || !target) {
                    s.write("HTTP/1.1 403 Forbidden\r\n\r\n");
                    s.end();
                    return;
                }
                const host = match[1];
                s.data.host = host;
                Bun.connect<SocketData>({
                    ...target,
                    socket: {
                        open(u) {
                            u.data = { pending: [], ended: false, host };
                            // The TCP handshake to the origin costs one RTT.
                            setTimeout(() => {
                                s.data.peer = u;
                                writeOut(
                                    client,
                                    encoder.encode(
                                        "HTTP/1.1 200 Connection Established\r\n\r\n"
                                    )
                                );
                            }, rtt());
                        },
                        data(_u, d) {
                            down(client, new Uint8Array(d), host);
                        },
                        drain(u) {
                            flush(u);
                        },
                        close() {
                            down(client, null, host);
                        },
                        error() {
                            down(client, null, host);
                        },
                    },
                }).catch(() => {
                    s.write("HTTP/1.1 502 Bad Gateway\r\n\r\n");
                    s.end();
                });
            },
            drain(s) {
                flush(s);
            },
            close(s) {
                if (s.data.peer) up(s.data.peer, null, s.data.host);
            },
            error() {},
        },
    });
}
