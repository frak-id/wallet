/** @ignore */
export type PostHogProperties = Record<string, unknown>;

/** @ignore */
export type PostHogEvent = {
    event: string;
    distinct_id: string;
    uuid: string;
    timestamp: string;
    properties: PostHogProperties;
};

/** @ignore */
export type PostHogClientOptions = {
    host: string;
    token: string;
    /** Read on every event until `identify()`, so a late id re-keys later events. */
    anonymousId: () => string;
    /** Never identify: every event stays personless. */
    personless?: boolean;
    /** `get` borrows a session (the listener uses the SDK's); without a value, one is kept in `sessionStorage`. */
    session: { storageKey: string; get?: () => string | undefined };
    /** `localStorage` key keeping the identified id across loads. */
    identityStorageKey?: string;
    /** `localStorage` key recording which person each anonymous id was linked to. */
    linkStorageKey?: string;
    /** Send `$pageleave` on `pagehide`. */
    pageleave?: boolean;
    /** Last chance to rewrite or drop (`undefined`) an event before it is queued. */
    beforeSend?: (event: PostHogEvent) => PostHogEvent | undefined;
    flushIntervalMs?: number;
    flushAt?: number;
};

/** @ignore */
export type PostHogClient = {
    capture(event: string, properties?: PostHogProperties): void;
    capturePageview(properties?: PostHogProperties): void;
    /** Super properties merged into every event; an `undefined` value deletes the key. */
    register(properties: PostHogProperties): void;
    identify(distinctId: string, personProperties?: PostHogProperties): void;
    /** Sent as `$set` once identified, buffered into the next `$identify` before. */
    setPersonProperties(properties: PostHogProperties): void;
    reset(): void;
    flush(): void;
    /** Flush and detach the page listeners. */
    close(): void;
    readonly distinctId: string;
    readonly sessionId: string;
    readonly isIdentified: boolean;
};

const SESSION_IDLE_MS = 30 * 60 * 1000;
const SESSION_MAX_MS = 24 * 60 * 60 * 1000;
// Browsers cap the bodies of in-flight `keepalive` requests at 64 KB in total.
const KEEPALIVE_BODY_LIMIT = 60_000;
const RETRY_DELAY_MS = 3_000;
const LINK_RECORD_LIMIT = 20;

type SessionState = { id: string; startedAt: number; lastActivityAt: number };

/** `owners`: anonymous id → the person it was merged into; `persons`: id → hash of its last `$set`. */
type LinkRecord = {
    owners: Record<string, string>;
    persons: Record<string, string>;
};

/** RFC 9562 UUIDv7: PostHog reads a session's start time from its `$session_id`. */
export function uuidv7(now: number = Date.now()): string {
    const bytes = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < 6; i++) {
        bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256;
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
    return [
        hex.slice(0, 4),
        hex.slice(4, 6),
        hex.slice(6, 8),
        hex.slice(8, 10),
        hex.slice(10, 16),
    ]
        .map((part) => part.join(""))
        .join("-");
}

function readStorage(storage: () => Storage, key: string): string | null {
    try {
        return storage().getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(
    storage: () => Storage,
    key: string,
    value: string | null
): boolean {
    try {
        if (value === null) storage().removeItem(key);
        else storage().setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

const local = () => window.localStorage;
const session = () => window.sessionStorage;

/** Allowlist: tokens ride in query params and fragments (`sso`, `fmt`, `#code=`, `#blob=`), only `utm_*` survives. */
function cleanUrl(href: string): string {
    try {
        const url = new URL(href);
        url.hash = "";
        url.username = "";
        url.password = "";
        for (const key of Array.from(url.searchParams.keys())) {
            if (!key.toLowerCase().startsWith("utm_")) {
                url.searchParams.delete(key);
            }
        }
        return url.toString();
    } catch {
        return (href.split(/[?#]/)[0] ?? "").replace(/\/\/[^/@]*@/, "//");
    }
}

const URL_IN_TEXT = /\b[a-z][a-z\d+.-]*:\/\/[^\s"'<>`]+/gi;

/** Any URL anywhere in the properties (`contextUrl`, a share `link`, an error message) is cleaned too. */
function scrubUrls(value: unknown, depth = 0): unknown {
    // JSON.stringify throws on a bigint, which would drop the whole batch.
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "string") {
        return value.includes("://")
            ? value.replace(URL_IN_TEXT, (url) => cleanUrl(url))
            : value;
    }
    if (typeof value !== "object" || value === null) return value;
    // Too deep to scrub: dropped, never sent raw.
    if (depth > 6) return undefined;
    // What JSON.stringify would send: `URL`, `Date` and the like through `toJSON`.
    const toJSON = (value as { toJSON?: () => unknown }).toJSON;
    if (typeof toJSON === "function") {
        return scrubUrls(toJSON.call(value), depth + 1);
    }
    if (Array.isArray(value)) {
        return value.map((item) => scrubUrls(item, depth + 1));
    }
    const scrubbed: PostHogProperties = {};
    for (const [key, item] of Object.entries(value)) {
        scrubbed[key] = scrubUrls(item, depth + 1);
    }
    return scrubbed;
}

function referrerProperties(referrer: string): PostHogProperties {
    let domain = "$direct";
    try {
        domain = new URL(referrer).host || "$direct";
    } catch {}
    return { $referrer: referrer || "$direct", $referring_domain: domain };
}

function pageProperties(): PostHogProperties {
    if (typeof window === "undefined") return {};
    return {
        $current_url: window.location.href,
        $host: window.location.host,
        $pathname: window.location.pathname,
        ...referrerProperties(document.referrer),
        $raw_user_agent: window.navigator?.userAgent,
        $screen_width: window.screen?.width,
        $screen_height: window.screen?.height,
        $viewport_width: window.innerWidth,
        $viewport_height: window.innerHeight,
    };
}

/** A state without finite timestamps would never expire. */
function parseSession(raw: string | null): SessionState | undefined {
    if (!raw) return;
    try {
        const parsed: Partial<SessionState> | null = JSON.parse(raw);
        if (
            typeof parsed?.id === "string" &&
            Number.isFinite(parsed.startedAt) &&
            Number.isFinite(parsed.lastActivityAt)
        ) {
            return parsed as SessionState;
        }
    } catch {}
    return;
}

/** `peek` reads (rotating an expired session), `touch` also records activity. */
function createSessionReader(option: PostHogClientOptions["session"]): {
    peek: () => string;
    touch: () => string;
    rotate: () => void;
} {
    let memory: SessionState | undefined;
    // After a failed write, storage holds an older state than memory.
    let trustStorage = true;
    const save = (state: SessionState | null) => {
        memory = state ?? undefined;
        const raw = state ? JSON.stringify(state) : null;
        if (!writeStorage(session, option.storageKey, raw)) {
            trustStorage = false;
        }
    };
    const current = (now: number, active: boolean): string => {
        const stored = trustStorage
            ? parseSession(readStorage(session, option.storageKey))
            : undefined;
        let state =
            stored?.id &&
            (!memory || stored.lastActivityAt >= memory.lastActivityAt)
                ? stored
                : memory;
        if (
            !state?.id ||
            now - state.lastActivityAt > SESSION_IDLE_MS ||
            now - state.startedAt > SESSION_MAX_MS
        ) {
            state = { id: uuidv7(now), startedAt: now, lastActivityAt: now };
        } else if (active) {
            state = { ...state, lastActivityAt: now };
        } else {
            memory = state;
            return state.id;
        }
        save(state);
        return state.id;
    };
    const read = (active: boolean) =>
        option.get?.() || current(Date.now(), active);
    return {
        peek: () => read(false),
        touch: () => read(true),
        rotate: () => save(null),
    };
}

type Chunk = { events: PostHogEvent[]; size: number };

/** A single event over `limit` still gets its own chunk, which `size` reveals. */
function chunkBySize(events: PostHogEvent[], limit: number): Chunk[] {
    const encoder = new TextEncoder();
    const chunks: Chunk[] = [];
    let current: Chunk = { events: [], size: 0 };
    for (const event of events) {
        const eventSize = encoder.encode(JSON.stringify(event)).length;
        if (current.events.length > 0 && current.size + eventSize > limit) {
            chunks.push(current);
            current = { events: [], size: 0 };
        }
        current.events.push(event);
        current.size += eventSize;
    }
    if (current.events.length > 0) chunks.push(current);
    return chunks;
}

/** Order-independent hash of a `$set`, so an unchanged person is never sent again. */
function hashProperties(properties: PostHogProperties): string {
    const text = JSON.stringify(
        Object.keys(properties)
            .sort()
            .map((key) => [key, properties[key]])
    );
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    }
    return (hash >>> 0).toString(36);
}

/** Set `key` as the newest entry, dropping the oldest past the cap. */
function remember(map: Record<string, string>, key: string, value: string) {
    delete map[key];
    map[key] = value;
    const keys = Object.keys(map);
    const excess = Math.max(0, keys.length - LINK_RECORD_LIMIT);
    for (const old of keys.slice(0, excess)) delete map[old];
}

function createLinkStore(storageKey: string | undefined): {
    read: () => LinkRecord;
    /** `false` when the record could not be persisted. */
    write: (record: LinkRecord) => boolean;
} {
    let memory: LinkRecord = { owners: {}, persons: {} };
    // After a failed write, storage misses links memory has: trusting it would merge two people.
    let trustStorage = true;
    return {
        read() {
            const raw =
                storageKey && trustStorage
                    ? readStorage(local, storageKey)
                    : null;
            try {
                if (raw) {
                    const parsed = JSON.parse(raw) as Partial<LinkRecord>;
                    return {
                        owners: { ...parsed.owners },
                        persons: { ...parsed.persons },
                    };
                }
            } catch {}
            return memory;
        },
        write(record) {
            memory = record;
            if (
                storageKey &&
                !writeStorage(local, storageKey, JSON.stringify(record))
            ) {
                trustStorage = false;
            }
            return trustStorage;
        },
    };
}

/**
 * Batched PostHog capture without posthog-js: personless until `identify()`,
 * no cookie, one `/batch/` request per flush. Every method swallows its own
 * errors, so analytics never breaks a caller.
 * @ignore
 */
export function createPostHogClient(
    options: PostHogClientOptions
): PostHogClient {
    const {
        host,
        token,
        personless = false,
        flushIntervalMs = 2_000,
        flushAt = 20,
    } = options;
    const sessions = createSessionReader(options.session);
    const links = createLinkStore(options.linkStorageKey);
    const superProperties: PostHogProperties = {};
    const bufferedPersonProperties: PostHogProperties = {};
    let queue: PostHogEvent[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let identifiedId =
        !personless && options.identityStorageKey
            ? (readStorage(local, options.identityStorageKey) ?? undefined)
            : undefined;

    const distinctId = () => identifiedId ?? options.anonymousId();

    const send = (
        batch: PostHogEvent[],
        keepalive: boolean,
        retry: boolean
    ) => {
        const body = JSON.stringify({
            api_key: token,
            sent_at: new Date().toISOString(),
            batch,
        });
        const onFailure = () => {
            if (retry)
                setTimeout(() => send(batch, false, false), RETRY_DELAY_MS);
        };
        fetch(`${host}/batch/`, {
            method: "POST",
            // A simple request: no preflight, which `keepalive` cannot always afford.
            headers: { "Content-Type": "text/plain" },
            body,
            keepalive,
        })
            .then((response) => {
                if (response.status === 429 || response.status >= 500) {
                    onFailure();
                }
            })
            .catch(onFailure);
    };

    const flushQueue = (unloading: boolean) => {
        try {
            if (timer) clearTimeout(timer);
            timer = undefined;
            if (queue.length === 0) return;
            const events = queue;
            queue = [];
            if (!unloading) {
                send(events, false, true);
                return;
            }
            // Only the first chunk fits the keepalive budget; the rest is best effort.
            const chunks = chunkBySize(events, KEEPALIVE_BODY_LIMIT);
            chunks.forEach((chunk, index) => {
                const keepalive =
                    index === 0 && chunk.size <= KEEPALIVE_BODY_LIMIT;
                send(chunk.events, keepalive, false);
            });
        } catch {}
    };

    const enqueue = (
        event: string,
        properties: PostHogProperties = {},
        unloading = false
    ) => {
        const built: PostHogEvent = {
            event,
            distinct_id: distinctId(),
            uuid: uuidv7(),
            timestamp: new Date().toISOString(),
            properties: {
                ...(scrubUrls({
                    ...pageProperties(),
                    ...superProperties,
                    ...properties,
                }) as PostHogProperties),
                $session_id: sessions.touch(),
                ...((personless || !identifiedId) && {
                    $process_person_profile: false,
                }),
            },
        };
        const final = options.beforeSend ? options.beforeSend(built) : built;
        if (!final) return;
        queue.push(final);
        // While unloading, the caller's keepalive flush sends it.
        if (unloading) return;
        if (queue.length >= flushAt) {
            flushQueue(false);
        } else {
            timer ??= setTimeout(() => flushQueue(false), flushIntervalMs);
        }
    };

    const capture = (
        event: string,
        properties?: PostHogProperties,
        unloading = false
    ) => {
        try {
            enqueue(event, properties, unloading);
        } catch {}
    };
    const clearBufferedPersonProperties = () => {
        for (const key of Object.keys(bufferedPersonProperties)) {
            delete bufferedPersonProperties[key];
        }
    };

    const reset = () => {
        try {
            identifiedId = undefined;
            clearBufferedPersonProperties();
            if (options.identityStorageKey) {
                writeStorage(local, options.identityStorageKey, null);
            }
            sessions.rotate();
        } catch {}
    };

    const onHidden = () => {
        if (document.visibilityState === "hidden") flushQueue(true);
    };
    // One `$pageleave` per shown page: bfcache can hide the same page again later.
    let left = false;
    const onPagehide = () => {
        if (options.pageleave && !left) capture("$pageleave", {}, true);
        left = true;
        flushQueue(true);
    };
    const onPageshow = () => {
        left = false;
    };
    if (typeof window !== "undefined") {
        document.addEventListener("visibilitychange", onHidden);
        window.addEventListener("pagehide", onPagehide);
        window.addEventListener("pageshow", onPageshow);
    }

    return {
        capture,
        capturePageview: (properties) => capture("$pageview", properties),
        register(properties) {
            try {
                for (const [key, value] of Object.entries(properties)) {
                    if (value === undefined) delete superProperties[key];
                    else superProperties[key] = value;
                }
            } catch {}
        },
        identify(id, personProperties) {
            try {
                if (personless || !id) return;
                if (identifiedId && identifiedId !== id) reset();
                const anonymousId = options.anonymousId();
                const $set = {
                    ...bufferedPersonProperties,
                    ...personProperties,
                };
                const hash = hashProperties($set);
                const record = links.read();
                // An anonymous id merges into one person only: reset() falls back to the same id.
                const owner = record.owners[anonymousId];
                identifiedId = id;
                if (options.identityStorageKey) {
                    writeStorage(local, options.identityStorageKey, id);
                }
                clearBufferedPersonProperties();
                const unchanged =
                    owner !== undefined && record.persons[id] === hash;
                // Re-set the owner even when known: it is the newest entry, never the one evicted.
                remember(record.owners, anonymousId, owner ?? id);
                remember(record.persons, id, hash);
                // An owner that cannot be persisted would be forgotten on reload: never link then.
                const persisted = links.write(record);
                if (unchanged) return;
                enqueue("$identify", {
                    ...(owner === undefined &&
                        persisted &&
                        anonymousId !== id && {
                            $anon_distinct_id: anonymousId,
                        }),
                    $set,
                });
            } catch {}
        },
        setPersonProperties(properties) {
            if (personless) return;
            if (identifiedId) capture("$set", { $set: properties });
            else Object.assign(bufferedPersonProperties, properties);
        },
        reset,
        flush: () => flushQueue(false),
        close() {
            flushQueue(true);
            if (typeof window === "undefined") return;
            document.removeEventListener("visibilitychange", onHidden);
            window.removeEventListener("pagehide", onPagehide);
            window.removeEventListener("pageshow", onPageshow);
        },
        get distinctId() {
            try {
                return distinctId();
            } catch {
                return "";
            }
        },
        get sessionId() {
            try {
                return sessions.peek();
            } catch {
                return "";
            }
        },
        get isIdentified() {
            return identifiedId !== undefined;
        },
    };
}
