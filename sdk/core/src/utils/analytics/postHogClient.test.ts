import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    createPostHogClient,
    type PostHogClientOptions,
    type PostHogEvent,
    uuidv7,
} from "./postHogClient";

const HOST = "https://e.example";
const TOKEN = "phc_test";
const UUID_V7 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type SentBatch = { api_key: string; sent_at: string; batch: PostHogEvent[] };

describe("createPostHogClient", () => {
    let fetchMock: ReturnType<typeof vi.fn>;
    const clients: { close(): void }[] = [];

    const make = (overrides: Partial<PostHogClientOptions> = {}) => {
        const client = createPostHogClient({
            host: HOST,
            token: TOKEN,
            anonymousId: () => "anon-1",
            session: { storageKey: "test_session" },
            identityStorageKey: "test_identity",
            linkStorageKey: "test_links",
            ...overrides,
        });
        clients.push(client);
        return client;
    };

    const batches = (): SentBatch[] =>
        fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
    const events = () => batches().flatMap((b) => b.batch);
    const identifies = () => events().filter((e) => e.event === "$identify");
    const pageAt = (path: string, referrer = "") => {
        window.history.replaceState({}, "", path);
        Object.defineProperty(document, "referrer", {
            value: referrer,
            configurable: true,
        });
    };

    beforeEach(() => {
        vi.useFakeTimers();
        fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
        vi.stubGlobal("fetch", fetchMock);
        window.sessionStorage.clear();
        window.localStorage.clear();
    });

    afterEach(() => {
        for (const client of clients.splice(0)) client.close();
        pageAt("/");
        vi.restoreAllMocks();
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("batches events and sends them as text/plain after the interval", () => {
        const client = make();
        client.capture("a", { x: 1 });
        client.capture("b");
        expect(fetchMock).not.toHaveBeenCalled();

        vi.advanceTimersByTime(2_000);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] ?? [];
        expect(url).toBe(`${HOST}/batch/`);
        expect(init).toMatchObject({
            method: "POST",
            keepalive: false,
            headers: { "Content-Type": "text/plain" },
        });
        const [sent] = batches();
        expect(sent?.api_key).toBe(TOKEN);
        expect(sent?.sent_at).toEqual(expect.any(String));
        expect(sent?.batch.map((e) => e.event)).toEqual(["a", "b"]);
        const [first] = sent?.batch ?? [];
        expect(first?.uuid).toMatch(UUID_V7);
        expect(first?.distinct_id).toBe("anon-1");
        expect(first?.properties).toMatchObject({
            x: 1,
            $process_person_profile: false,
            $session_id: expect.stringMatching(UUID_V7),
            $current_url: window.location.href,
            $host: window.location.host,
            $referrer: "$direct",
        });
    });

    it("flushes as soon as flushAt events are queued", () => {
        const client = make({ flushAt: 2 });
        client.capture("a");
        client.capture("b");
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("keeps one session across events and clients of the same tab", () => {
        make().capture("a");
        make().capture("b");
        vi.advanceTimersByTime(2_000);
        const [a, b] = events();
        expect(a?.properties.$session_id).toBe(b?.properties.$session_id);
    });

    it("rotates the session after 30 minutes of inactivity", () => {
        const client = make();
        const first = client.sessionId;
        vi.advanceTimersByTime(31 * 60 * 1000);
        expect(client.sessionId).not.toBe(first);
    });

    it("does not count reading sessionId as activity", () => {
        const client = make();
        const first = client.sessionId;
        vi.advanceTimersByTime(20 * 60 * 1000);
        expect(client.sessionId).toBe(first);
        vi.advanceTimersByTime(20 * 60 * 1000);
        expect(client.sessionId).not.toBe(first);
    });

    it("keeps the session alive while events are captured", () => {
        const client = make();
        const first = client.sessionId;
        vi.advanceTimersByTime(20 * 60 * 1000);
        client.capture("a");
        vi.advanceTimersByTime(20 * 60 * 1000);
        expect(client.sessionId).toBe(first);
    });

    it("keeps its newer in-memory session when sessionStorage writes fail", () => {
        const client = make();
        const first = client.sessionId;
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("quota");
        });
        vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
            throw new Error("quota");
        });
        client.reset();
        const second = client.sessionId;
        expect(second).not.toBe(first);
        vi.advanceTimersByTime(20 * 60 * 1000);
        client.capture("a");
        vi.advanceTimersByTime(20 * 60 * 1000);
        expect(client.sessionId).toBe(second);
    });

    it("borrows the session id when the getter has one", () => {
        const client = make({
            session: { storageKey: "test_session", get: () => "sdk-session" },
        });
        client.capture("a");
        vi.advanceTimersByTime(2_000);
        expect(events()[0]?.properties.$session_id).toBe("sdk-session");
    });

    it("falls back to its own tab session when the getter has none", () => {
        const session = { storageKey: "test_session", get: () => undefined };
        const first = make({ session }).sessionId;
        expect(first).toMatch(UUID_V7);
        expect(make({ session }).sessionId).toBe(first);
    });

    it("identifies with the anonymous id and buffered person properties", () => {
        const client = make();
        client.setPersonProperties({ install_source: "store" });
        client.capture("before");
        client.identify("group-1", { wallet: "0xabc" });
        client.capture("after");
        vi.advanceTimersByTime(2_000);

        const [before, identify, after] = events();
        expect(before?.distinct_id).toBe("anon-1");
        expect(identify).toMatchObject({
            event: "$identify",
            distinct_id: "group-1",
            properties: {
                $anon_distinct_id: "anon-1",
                $set: { install_source: "store", wallet: "0xabc" },
            },
        });
        expect(identify?.properties).not.toHaveProperty(
            "$process_person_profile"
        );
        expect(after?.distinct_id).toBe("group-1");
        expect(client.isIdentified).toBe(true);
        expect(window.localStorage.getItem("test_identity")).toBe("group-1");
    });

    it("does not re-identify an id it already holds, even after a reload", () => {
        make().identify("group-1");
        const reloaded = make();
        reloaded.identify("group-1");
        vi.advanceTimersByTime(2_000);
        expect(identifies()).toHaveLength(1);
        expect(reloaded.distinctId).toBe("group-1");
    });

    it("never links an anonymous id owned by the previous user to the next one", () => {
        const client = make();
        client.identify("group-a", { wallet: "0xa" });
        client.reset();
        client.identify("group-b", { wallet: "0xb" });
        vi.advanceTimersByTime(2_000);
        const [a, b] = identifies();
        expect(a?.properties.$anon_distinct_id).toBe("anon-1");
        expect(b?.distinct_id).toBe("group-b");
        expect(b?.properties).not.toHaveProperty("$anon_distinct_id");
        expect(b?.properties.$set).toEqual({ wallet: "0xb" });
    });

    it("resets before identifying another person, without linking the anonymous id", () => {
        const client = make();
        client.identify("group-a", { wallet: "0xa" });
        const session = client.sessionId;
        client.identify("group-b", { wallet: "0xb" });
        vi.advanceTimersByTime(2_000);
        const [, b] = identifies();
        expect(b?.distinct_id).toBe("group-b");
        expect(b?.properties).not.toHaveProperty("$anon_distinct_id");
        expect(client.sessionId).not.toBe(session);
    });

    it("sends nothing when a reload identifies the same person with the same properties", () => {
        make({ identityStorageKey: undefined }).identify("group-a", {
            wallet: "0xa",
        });
        const reloaded = make({ identityStorageKey: undefined });
        reloaded.identify("group-a", { wallet: "0xa" });
        vi.advanceTimersByTime(2_000);
        expect(identifies()).toHaveLength(1);
        expect(reloaded.distinctId).toBe("group-a");
        expect(reloaded.isIdentified).toBe(true);
    });

    it("sends nothing when the next user reloads on a device the previous user owns", () => {
        const client = make();
        client.identify("group-a", { wallet: "0xa" });
        client.reset();
        client.identify("group-b", { wallet: "0xb" });
        make().identify("group-b", { wallet: "0xb" });
        vi.advanceTimersByTime(2_000);
        expect(identifies().map((e) => e.distinct_id)).toEqual([
            "group-a",
            "group-b",
        ]);
    });

    it("never links when the link record cannot be saved", () => {
        vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
            throw new Error("QuotaExceededError");
        });
        make().identify("group-a");
        vi.advanceTimersByTime(2_000);
        expect(identifies()[0]?.properties).not.toHaveProperty(
            "$anon_distinct_id"
        );
    });

    it("never evicts the owner of the anonymous id in use", () => {
        let anonymous = "anon-1";
        const client = make({ anonymousId: () => anonymous });
        client.identify("group-a");
        for (let i = 0; i < 25; i++) {
            anonymous = `device-${i}`;
            client.identify(`group-${i}`);
            anonymous = "anon-1";
            client.identify("group-a");
        }
        const record = JSON.parse(
            window.localStorage.getItem("test_links") ?? "{}"
        );
        expect(record.owners["anon-1"]).toBe("group-a");
    });

    it("sends only $set when a known person's properties change", () => {
        make().identify("group-a", { wallet: "0xa" });
        make().identify("group-a", { wallet: "0xc" });
        vi.advanceTimersByTime(2_000);
        const [, changed] = identifies();
        expect(changed?.distinct_id).toBe("group-a");
        expect(changed?.properties).not.toHaveProperty("$anon_distinct_id");
        expect(changed?.properties.$set).toEqual({ wallet: "0xc" });
    });

    it("keeps at most 20 links", () => {
        let anonymous = 0;
        const client = make({ anonymousId: () => `anon-${anonymous}` });
        for (let i = 0; i < 25; i++) {
            anonymous = i;
            client.identify(`group-${i}`);
        }
        const record = JSON.parse(
            window.localStorage.getItem("test_links") ?? "{}"
        );
        expect(Object.keys(record.owners)).toHaveLength(20);
        expect(Object.keys(record.persons)).toHaveLength(20);
        expect(record.persons).not.toHaveProperty("group-0");
        expect(record.persons).toHaveProperty("group-24");
    });

    it("sends $set once identified", () => {
        const client = make();
        client.identify("group-1");
        client.setPersonProperties({ locale: "fr" });
        vi.advanceTimersByTime(2_000);
        expect(events()[1]).toMatchObject({
            event: "$set",
            distinct_id: "group-1",
            properties: { $set: { locale: "fr" } },
        });
    });

    it("goes back to the anonymous id and a new session on reset", () => {
        const client = make();
        client.identify("group-1");
        const session = client.sessionId;
        client.reset();
        expect(client.distinctId).toBe("anon-1");
        expect(client.isIdentified).toBe(false);
        expect(client.sessionId).not.toBe(session);
        expect(window.localStorage.getItem("test_identity")).toBeNull();
    });

    it("never identifies a personless client", () => {
        const client = make({ personless: true });
        client.identify("group-1");
        client.setPersonProperties({ a: 1 });
        client.capture("a");
        vi.advanceTimersByTime(2_000);
        expect(events().map((e) => e.event)).toEqual(["a"]);
        expect(events()[0]?.properties.$process_person_profile).toBe(false);
    });

    it("merges super properties and deletes undefined ones", () => {
        const client = make();
        client.register({ merchant_id: "m1", wallet: "0x1" });
        client.register({ wallet: undefined });
        client.capture("a", { merchant_id: "m2" });
        vi.advanceTimersByTime(2_000);
        const properties = events()[0]?.properties;
        expect(properties?.merchant_id).toBe("m2");
        expect(properties).not.toHaveProperty("wallet");
    });

    it("lets beforeSend rewrite or drop events", () => {
        const client = make({
            beforeSend: (event) =>
                event.event === "drop"
                    ? undefined
                    : { ...event, properties: { ...event.properties, x: 2 } },
        });
        client.capture("drop");
        client.capture("keep");
        vi.advanceTimersByTime(2_000);
        expect(events().map((e) => [e.event, e.properties.x])).toEqual([
            ["keep", 2],
        ]);
    });

    it("flushes a $pageleave on pagehide, only the first chunk under 60 KB with keepalive", () => {
        const client = make({ pageleave: true });
        const big = "x".repeat(25_000);
        client.capture("a", { big });
        client.capture("b", { big });
        client.capture("c", { big });

        window.dispatchEvent(new Event("pagehide"));
        window.dispatchEvent(new Event("pagehide"));

        expect(fetchMock.mock.calls.map(([, init]) => init.keepalive)).toEqual([
            true,
            false,
        ]);
        const [, first] = fetchMock.mock.calls[0] ?? [];
        expect(new TextEncoder().encode(first.body).length).toBeLessThan(
            64_000
        );
        expect(events().map((e) => e.event)).toEqual([
            "a",
            "b",
            "c",
            "$pageleave",
        ]);
    });

    it("measures chunks in bytes, not characters", () => {
        const client = make();
        const wide = "é".repeat(20_000);
        client.capture("a", { wide });
        client.capture("b", { wide });
        window.dispatchEvent(new Event("pagehide"));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("does not flush without keepalive when $pageleave reaches flushAt", () => {
        const client = make({ pageleave: true, flushAt: 2 });
        client.capture("a");
        window.dispatchEvent(new Event("pagehide"));
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0]?.[1].keepalive).toBe(true);
        expect(events().map((e) => e.event)).toEqual(["a", "$pageleave"]);
    });

    it("retries a failed batch once", async () => {
        fetchMock.mockResolvedValue(new Response("", { status: 503 }));
        make().capture("a");
        await vi.advanceTimersByTimeAsync(2_000);
        await vi.advanceTimersByTimeAsync(3_000);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([
        ["/p?sso=jwt", "/p"],
        ["/p?fmt=merge-token&lang=fr", "/p"],
        ["/p?fCtx=abc", "/p"],
        ["/install?p=proof&email=a%40b.c", "/install"],
        ["/login#code=123456", "/login"],
        ["/recovery#blob=encrypted", "/recovery"],
        ["/p?utm_source=x&UTM_Medium=y&sid=1", "/p?utm_source=x&UTM_Medium=y"],
    ])("keeps only utm_* params of %s", (path, expected) => {
        pageAt(path);
        make().capture("a");
        vi.advanceTimersByTime(2_000);
        expect(events()[0]?.properties.$current_url).toBe(
            `${window.location.origin}${expected}`
        );
    });

    it("cleans the referrer and derives its domain from the cleaned URL", () => {
        pageAt(
            "/",
            "https://shop.example/cart?checkoutToken=t&utm_campaign=c#code=1"
        );
        make().capture("a");
        vi.advanceTimersByTime(2_000);
        expect(events()[0]?.properties).toMatchObject({
            $referrer: "https://shop.example/cart?utm_campaign=c",
            $referring_domain: "shop.example",
        });
    });

    it("cleans URLs held in any property, nested ones included", () => {
        const client = make();
        client.register({
            contextUrl: "https://shop.example/thanks?key=wc_order_1&fCtx=x",
        });
        client.capture("$exception", {
            link: "https://shop.example/p?fCtx=abc&utm_source=s#frag",
            $exception_list: [
                {
                    value: "fetch https://rpc.example/v1?token=secret failed",
                },
            ],
            auth: "https://user:pass@api.example/x",
        });
        vi.advanceTimersByTime(2_000);
        expect(events()[0]?.properties).toMatchObject({
            contextUrl: "https://shop.example/thanks",
            link: "https://shop.example/p?utm_source=s",
            $exception_list: [{ value: "fetch https://rpc.example/v1 failed" }],
            auth: "https://api.example/x",
        });
    });

    it("cleans URLs inside class instances and leaves other values as serialised", () => {
        const error = Object.assign(new Error("rpc"), {
            url: "https://rpc.example/v1?token=secret",
        });
        const frame = {
            filename: "https://wallet.example/assets/a.js",
            lineno: 3,
        };
        make().capture("a", {
            page: new URL("https://shop.example/p?sso=jwt"),
            at: new Date(0),
            error,
            frames: [frame],
            count: 2,
            ok: true,
            broken: "see https://u:p@host:99999/x?token=t",
        });
        vi.advanceTimersByTime(2_000);
        expect(events()[0]?.properties).toMatchObject({
            page: "https://shop.example/p",
            at: "1970-01-01T00:00:00.000Z",
            error: { url: "https://rpc.example/v1" },
            frames: [frame],
            count: 2,
            ok: true,
            broken: "see https://host:99999/x",
        });
    });

    it("cleans non-http page URLs such as the iOS app's tauri://localhost", () => {
        pageAt("/", "tauri://localhost/sso?sso=jwt#x");
        make().capture("a");
        vi.advanceTimersByTime(2_000);
        expect(events()[0]?.properties.$referrer).toBe("tauri://localhost/sso");
    });

    const hidePage = (state: DocumentVisibilityState = "hidden") => {
        vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
        document.dispatchEvent(new Event("visibilitychange"));
    };

    it("flushes with keepalive when the page is hidden", () => {
        make().capture("a");
        hidePage();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0]?.[1].keepalive).toBe(true);
    });

    it("does not flush when the page becomes visible", () => {
        make().capture("a");
        hidePage("visible");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("sends one $pageleave per shown page, again after a bfcache restore", () => {
        make({ pageleave: true });
        window.dispatchEvent(new Event("pagehide"));
        window.dispatchEvent(new Event("pagehide"));
        window.dispatchEvent(new Event("pageshow"));
        window.dispatchEvent(new Event("pagehide"));
        expect(
            events().filter((event) => event.event === "$pageleave")
        ).toHaveLength(2);
    });

    it("detaches its page listeners on close", () => {
        make({ pageleave: true }).close();
        window.dispatchEvent(new Event("pagehide"));
        hidePage();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("retries once after a network failure", async () => {
        fetchMock.mockRejectedValue(new TypeError("offline"));
        make().capture("a");
        await vi.advanceTimersByTimeAsync(2_000);
        await vi.advanceTimersByTimeAsync(3_000);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("does not retry a batch PostHog rejected", async () => {
        fetchMock.mockResolvedValue(new Response("", { status: 400 }));
        make().capture("a");
        await vi.advanceTimersByTimeAsync(2_000);
        await vi.advanceTimersByTimeAsync(6_000);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("rotates an active session after 24 hours", () => {
        const client = make();
        const first = client.sessionId;
        for (let i = 0; i < 49; i++) {
            vi.advanceTimersByTime(29 * 60 * 1000);
            client.capture("a");
        }
        expect(client.sessionId).toBe(first);
        vi.advanceTimersByTime(29 * 60 * 1000);
        client.capture("a");
        expect(client.sessionId).not.toBe(first);
    });

    it.each([
        [JSON.stringify({ id: "stale" })],
        [JSON.stringify({ id: "stale", startedAt: "0", lastActivityAt: 0 })],
        ["null"],
    ])("replaces a stored session it cannot expire: %s", (raw) => {
        window.sessionStorage.setItem("test_session", raw);
        const client = make();
        expect(client.sessionId).toMatch(UUID_V7);
    });

    it("sends an event over the keepalive budget without keepalive", () => {
        make().capture("a", { big: "x".repeat(70_000) });
        window.dispatchEvent(new Event("pagehide"));
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0]?.[1].keepalive).toBe(false);
    });

    it("serialises a bigint instead of losing the batch", () => {
        const client = make();
        client.capture("a", { amount: 10n ** 20n, nested: { fee: 1n } });
        client.capture("b");
        vi.advanceTimersByTime(2_000);
        expect(events().map((event) => event.event)).toEqual(["a", "b"]);
        expect(events()[0]?.properties).toMatchObject({
            amount: "100000000000000000000",
            nested: { fee: "1" },
        });
    });

    it("answers empty ids when the host callbacks throw", () => {
        const boom = () => {
            throw new Error("boom");
        };
        const client = make({
            anonymousId: boom,
            session: { storageKey: "test_session", get: boom },
        });
        expect(client.distinctId).toBe("");
        expect(client.sessionId).toBe("");
    });

    it("never throws into the caller", () => {
        const client = make({
            anonymousId: () => {
                throw new Error("boom");
            },
        });
        expect(() => client.capture("a")).not.toThrow();
    });
});

describe("uuidv7", () => {
    it("encodes the millisecond timestamp in the first 48 bits", () => {
        const id = uuidv7(0x0123456789ab);
        expect(id).toMatch(UUID_V7);
        expect(id.replace(/-/g, "").slice(0, 12)).toBe("0123456789ab");
    });
});
