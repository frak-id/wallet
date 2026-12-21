import { log } from "@backend-infrastructure/external/logger";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RechargeClient } from "./RechargeClient";

vi.mock("@backend-infrastructure/external/logger", () => ({
    log: { warn: vi.fn() },
}));

const order = (id: number, externalId: string | null = String(id)) => ({
    id,
    type: "checkout",
    external_order_id: { ecommerce: externalId },
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

function stubFetch(response: Response | Error) {
    const fetchMock = vi.fn(async () => {
        if (response instanceof Error) throw response;
        return response;
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

function stubFetchSequence(...responses: Response[]) {
    const fetchMock = vi.fn(async () => {
        const next = responses.shift();
        if (!next) throw new Error("unexpected call");
        return next;
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

const calledUrls = (fetchMock: ReturnType<typeof stubFetch>) =>
    fetchMock.mock.calls.map((call) => (call as unknown as [string])[0]);

/** Lets the one-call-per-500 ms pacing elapse without waiting for it. */
async function settled<T>(call: Promise<T>): Promise<T> {
    await vi.runAllTimersAsync();
    return call;
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

/** As the live API answers a merchant-created token, captured 2026-12-16. */
const tokenInformation = (scopes: string[]) =>
    json({
        created_by_user_id: null,
        client: {
            contact_email: "ops@example.com",
            name: "[Private App] Frak",
        },
        contact_email: "ops@example.com",
        created_by_email: null,
        name: "Frak",
        scopes,
    });

describe("RechargeClient: token check", () => {
    it("pins the API version and sends the merchant token", async () => {
        const fetchMock = stubFetch(
            tokenInformation(["read_orders", "read_subscriptions"])
        );

        await settled(new RechargeClient().checkToken("tok"));

        const [url, init] = fetchMock.mock.calls[0] as unknown as [
            string,
            RequestInit,
        ];
        expect(url).toBe("https://api.rechargeapps.com/token_information");
        expect(init.headers).toMatchObject({
            "X-Recharge-Access-Token": "tok",
            "X-Recharge-Version": "2021-11",
        });
    });

    it("accepts a token holding both scopes the resolver reads, in one call", async () => {
        const fetchMock = stubFetch(
            tokenInformation([
                "read_customers",
                "read_orders",
                "read_subscriptions",
            ])
        );

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe("valid");
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("also reads the scopes wrapped in token_information, as the docs show them", async () => {
        stubFetch(
            json({
                token_information: {
                    name: "frak",
                    scopes: ["read_orders", "read_subscriptions"],
                },
            })
        );

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe("valid");
    });

    it("logs the key names of a body it cannot read, not its values", async () => {
        stubFetch(json({ name: "Frak", contact_email: "ops@example.com" }));

        await settled(new RechargeClient().checkToken("tok"));

        expect(log.warn).toHaveBeenCalledWith(
            { path: "/token_information", keys: ["name", "contact_email"] },
            "Recharge answered with an unexpected shape"
        );
    });

    it.each([
        ["read_orders", ["read_subscriptions"]],
        ["read_subscriptions", ["read_orders"]],
        ["both scopes", []],
    ])("rejects a token missing %s", async (_missing, scopes) => {
        stubFetch(tokenInformation(scopes));

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe("unauthorized");
    });

    it.each([
        ["an empty body", json({})],
        ["scopes that are not a list", json({ token_information: {} })],
        ["a body that is not JSON", new Response("<html>", { status: 200 })],
    ])("does not accept %s", async (_case, response) => {
        stubFetch(response);

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe("unavailable");
    });

    it.each([
        [401, "unauthorized"],
        [403, "unauthorized"],
        [429, "rate_limited"],
        [500, "unavailable"],
    ] as const)("checks a token: HTTP %i is %s", async (status, expected) => {
        stubFetch(json({}, status));

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe(expected);
    });
});

const lookup = (ids: string[], token = "tok") =>
    new RechargeClient().findOrdersByExternalIds(ids, token);

const BASE = "https://api.rechargeapps.com/orders";

describe("RechargeClient: order lookup", () => {
    it("asks for several Shopify order ids in one call, with their subscriptions", async () => {
        const fetchMock = stubFetch(
            json({
                orders: [order(7, "5551234"), order(8, "5551235")],
                next_cursor: null,
            })
        );

        const result = await lookup(["5551234", "5551235"]);

        expect(result).toMatchObject({ kind: "found" });
        expect(calledUrls(fetchMock)).toEqual([
            `${BASE}?external_order_ids=5551234%2C5551235&include=subscriptions&limit=250`,
        ]);
    });

    it("groups the orders by the Shopify order id they name", async () => {
        stubFetch(
            json({
                orders: [
                    order(8, "5551234"),
                    order(9, "5551235"),
                    order(7, "5551234"),
                ],
            })
        );

        const result = await lookup(["5551234", "5551235"]);

        expect(result.kind).toBe("found");
        const found = result.kind === "found" ? result.value : new Map();
        expect([...found.keys()]).toEqual(["5551234", "5551235"]);
        expect(found.get("5551234")?.map((o: { id: number }) => o.id)).toEqual([
            8, 7,
        ]);
        expect(found.get("5551235")?.map((o: { id: number }) => o.id)).toEqual([
            9,
        ]);
    });

    it("ignores the orders of ids it did not ask for, from a filter Recharge ignored", async () => {
        stubFetch(
            json({
                orders: [order(9, "999"), order(8, "5551234"), order(7, null)],
            })
        );

        const result = await lookup(["5551234"]);

        expect(result).toEqual({
            kind: "found",
            value: new Map([["5551234", [order(8, "5551234")]]]),
        });
    });

    it("leaves out an id Recharge does not know", async () => {
        stubFetch(json({ orders: [order(8, "5551234")] }));

        const result = await lookup(["5551234", "1"]);

        expect(result.kind === "found" && result.value.has("1")).toBe(false);
    });

    it("answers an empty map when Recharge knows none of the ids", async () => {
        stubFetch(json({ orders: [] }));

        await expect(lookup(["1"])).resolves.toEqual({
            kind: "found",
            value: new Map(),
        });
    });

    it("reads a numeric external order id", async () => {
        stubFetch(
            json({
                orders: [{ id: 7, external_order_id: { ecommerce: 5551234 } }],
            })
        );

        const result = await lookup(["5551234"]);

        expect(result.kind === "found" && result.value.has("5551234")).toBe(
            true
        );
    });

    it("keeps the subscriptions Recharge inlines on an order", async () => {
        stubFetch(
            json({
                orders: [
                    {
                        ...order(7, "5551234"),
                        include: {
                            subscriptions: [
                                {
                                    id: 9,
                                    order_interval_frequency: "1",
                                    charge_interval_frequency: 3,
                                },
                            ],
                        },
                    },
                ],
            })
        );

        const result = await lookup(["5551234"]);

        expect(
            result.kind === "found" &&
                result.value.get("5551234")?.[0]?.include?.subscriptions
        ).toEqual([
            {
                id: 9,
                order_interval_frequency: "1",
                charge_interval_frequency: 3,
            },
        ]);
    });

    it("splits more than 100 ids into calls of 100", async () => {
        const ids = Array.from({ length: 101 }, (_, i) => String(1000 + i));
        const fetchMock = stubFetchSequence(
            json({ orders: [order(1, "1000")] }),
            json({ orders: [order(2, "1100")] })
        );

        const result = await settled(lookup(ids));

        const asked = calledUrls(fetchMock).map(
            (url) =>
                new URL(url).searchParams.get("external_order_ids")?.split(",")
                    .length
        );
        expect(asked).toEqual([100, 1]);
        expect(result.kind === "found" && [...result.value.keys()]).toEqual([
            "1000",
            "1100",
        ]);
    });

    it("asks exactly 100 ids in one call", async () => {
        const ids = Array.from({ length: 100 }, (_, i) => String(1000 + i));
        const fetchMock = stubFetch(json({ orders: [] }));

        await settled(lookup(ids));

        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("asks a repeated id once", async () => {
        const fetchMock = stubFetch(json({ orders: [] }));

        await lookup(["1", "1"]);

        expect(calledUrls(fetchMock)[0]).toContain("external_order_ids=1&");
    });

    it("follows the cursor with the page size alone", async () => {
        const fetchMock = stubFetchSequence(
            json({ orders: [order(1, "other")], next_cursor: "abc" }),
            json({ orders: [order(2, "5551234")], next_cursor: "def" }),
            json({ orders: [order(3, "5551234")], next_cursor: null })
        );

        const result = await settled(lookup(["5551234"]));

        expect(
            result.kind === "found" &&
                result.value.get("5551234")?.map((o) => o.id)
        ).toEqual([2, 3]);
        expect(calledUrls(fetchMock)).toEqual([
            `${BASE}?external_order_ids=5551234&include=subscriptions&limit=250`,
            `${BASE}?cursor=abc&limit=250`,
            `${BASE}?cursor=def&limit=250`,
        ]);
    });

    it("reports a lookup still holding a cursor after a few pages as truncated, without its matches", async () => {
        const page = () =>
            json({ orders: [order(1, "5551234")], next_cursor: "c" });
        const fetchMock = stubFetchSequence(page(), page(), page(), page());

        await expect(settled(lookup(["5551234"]))).resolves.toEqual({
            kind: "truncated",
        });
        expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it("reports a truncated lookup without any match as truncated, not as unknown orders", async () => {
        const page = () => json({ orders: [order(1, "x")], next_cursor: "c" });
        stubFetchSequence(page(), page(), page(), page());

        await expect(settled(lookup(["5551234"]))).resolves.toEqual({
            kind: "truncated",
        });
    });

    it("reports a lookup the run's deadline cut short as truncated", async () => {
        const deadline = new AbortController();
        const fetchMock = stubFetchSequence(
            json({ orders: [order(1, "5551234")], next_cursor: "c" })
        );
        fetchMock.mockImplementationOnce(async () => {
            deadline.abort();
            return json({ orders: [order(1, "5551234")], next_cursor: "c" });
        });

        await expect(
            settled(
                new RechargeClient().findOrdersByExternalIds(
                    ["5551234"],
                    "tok",
                    { signal: deadline.signal, requests: 0 }
                )
            )
        ).resolves.toEqual({ kind: "truncated" });
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("reports a call the run's deadline aborted as truncated", async () => {
        const deadline = new AbortController();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => {
                deadline.abort();
                throw new DOMException("aborted", "AbortError");
            })
        );

        await expect(
            new RechargeClient().findOrdersByExternalIds(["1"], "tok", {
                signal: deadline.signal,
                requests: 0,
            })
        ).resolves.toEqual({ kind: "truncated" });
    });

    it("counts every request a lookup makes in the caller's scope", async () => {
        const ids = Array.from({ length: 101 }, (_, i) => String(1000 + i));
        stubFetchSequence(
            json({ orders: [], next_cursor: "abc" }),
            json({ orders: [] }),
            json({ orders: [] })
        );
        const scope = { requests: 1 };

        await settled(
            new RechargeClient().findOrdersByExternalIds(ids, "tok", scope)
        );

        expect(scope.requests).toBe(4);
    });

    it("spaces the pages of one lookup", async () => {
        const fetchMock = stubFetchSequence(
            json({ orders: [], next_cursor: "abc" }),
            json({ orders: [order(2, "5551234")] })
        );

        const pending = lookup(["5551234"]);
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(500);
        await pending;
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("reports a throttled later page instead of a partial answer", async () => {
        stubFetchSequence(
            json({ orders: [order(2, "5551234")], next_cursor: "abc" }),
            json({}, 429)
        );

        await expect(settled(lookup(["5551234"]))).resolves.toEqual({
            kind: "rate_limited",
            retryAfterMs: 2000,
        });
    });

    it("reports an answer of an unexpected shape as unavailable", async () => {
        stubFetch(json({ orders: "none" }));

        await expect(lookup(["1"])).resolves.toEqual({ kind: "unavailable" });
    });

    it("reports a not-found listing as unavailable, not as unknown orders", async () => {
        stubFetch(json({}, 404));

        await expect(lookup(["1"])).resolves.toEqual({ kind: "unavailable" });
    });
    it("lists the orders of a charge with their subscriptions, across pages", async () => {
        const sibling = (id: number) => ({ id, charge: { id: 555 } });
        const fetchMock = stubFetchSequence(
            json({ orders: [sibling(1)], next_cursor: "abc" }),
            json({ orders: [sibling(2)], next_cursor: null })
        );

        const result = await settled(
            new RechargeClient().findOrdersByChargeId("555", "tok")
        );

        expect(result).toMatchObject({
            kind: "found",
            value: [{ id: 1 }, { id: 2 }],
        });
        expect(calledUrls(fetchMock)).toEqual([
            `${BASE}?charge_id=555&include=subscriptions&limit=250`,
            `${BASE}?cursor=abc&limit=250`,
        ]);
    });

    it("distrusts a charge listing holding an order of another charge", async () => {
        stubFetch(
            json({
                orders: [
                    { id: 1, charge: { id: 555 } },
                    { id: 2, charge: { id: 556 } },
                ],
            })
        );

        await expect(
            new RechargeClient().findOrdersByChargeId("555", "tok")
        ).resolves.toEqual({ kind: "unavailable" });
    });

    it("distrusts a charge listing holding an order without a charge", async () => {
        stubFetch(json({ orders: [{ id: 1 }] }));

        await expect(
            new RechargeClient().findOrdersByChargeId("555", "tok")
        ).resolves.toEqual({ kind: "unavailable" });
    });

    it("reports a charge listing still holding a cursor after a few pages as truncated", async () => {
        const page = () =>
            json({
                orders: [{ id: 1, charge: { id: 555 } }],
                next_cursor: "c",
            });
        stubFetchSequence(page(), page(), page(), page());

        await expect(
            settled(new RechargeClient().findOrdersByChargeId("555", "tok"))
        ).resolves.toEqual({ kind: "truncated" });
    });

    it("reports a rejected token as unauthorized", async () => {
        stubFetch(json({ error: "nope" }, 401));

        await expect(lookup(["1"])).resolves.toEqual({ kind: "unauthorized" });
    });

    it("reports an unreachable Recharge as unavailable", async () => {
        stubFetch(new Error("network down"));

        await expect(lookup(["9"])).resolves.toEqual({ kind: "unavailable" });
    });

    it("reports a throttled token with Recharge's retry delay", async () => {
        stubFetch(
            new Response("{}", {
                status: 429,
                headers: { "Retry-After": "5" },
            })
        );

        await expect(lookup(["1"])).resolves.toEqual({
            kind: "rate_limited",
            retryAfterMs: 5000,
        });
    });

    it("honours a Retry-After given as a date", async () => {
        vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
        stubFetch(
            new Response("{}", {
                status: 429,
                headers: { "Retry-After": "Tue, 15 Dec 2026 10:10:00 GMT" },
            })
        );

        await expect(lookup(["1"])).resolves.toEqual({
            kind: "rate_limited",
            retryAfterMs: 600_000,
        });
    });

    it("honours a Retry-After of hours", async () => {
        stubFetch(
            new Response("{}", {
                status: 429,
                headers: { "Retry-After": "36000" },
            })
        );

        await expect(lookup(["1"])).resolves.toEqual({
            kind: "rate_limited",
            retryAfterMs: 36_000_000,
        });
    });

    it.each([
        ["invalid", "soon"],
        ["zero", "0"],
        ["negative", "-5"],
        ["past", "Mon, 14 Dec 2026 10:00:00 GMT"],
        ["shorter than Recharge's floor", "1"],
    ])("waits 2 seconds on a %s Retry-After", async (_case, header) => {
        vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
        stubFetch(
            new Response("{}", {
                status: 429,
                headers: { "Retry-After": header },
            })
        );

        await expect(lookup(["1"])).resolves.toEqual({
            kind: "rate_limited",
            retryAfterMs: 2000,
        });
    });

    it("waits 2 seconds on a throttled call without a retry delay", async () => {
        stubFetch(json({}, 429));

        await expect(lookup(["9"])).resolves.toEqual({
            kind: "rate_limited",
            retryAfterMs: 2000,
        });
    });

    it("spaces calls on one token to stay under the leak rate", async () => {
        vi.useFakeTimers();
        const fetchMock = stubFetch(json({ orders: [] }));
        const client = new RechargeClient();

        const first = client.findOrdersByExternalIds(["1"], "tok");
        const second = client.findOrdersByExternalIds(["2"], "tok");
        const otherToken = client.findOrdersByExternalIds(["3"], "other");
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        await vi.advanceTimersByTimeAsync(500);
        await Promise.all([first, second, otherToken]);
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("paces a token again after its slot has passed", async () => {
        vi.useFakeTimers();
        const fetchMock = stubFetch(json({ orders: [] }));
        const client = new RechargeClient();

        await client.findOrdersByExternalIds(["1"], "tok");
        await vi.advanceTimersByTimeAsync(5_000);
        await client.findOrdersByExternalIds(["2"], "tok");
        const third = client.findOrdersByExternalIds(["3"], "tok");
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        await vi.advanceTimersByTimeAsync(500);
        await third;
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("never keeps the raw token as a pacing key", async () => {
        stubFetch(json({ orders: [] }));
        const client = new RechargeClient();

        await client.findOrdersByExternalIds(["1"], "secret-token");

        const keys = [...Reflect.get(client, "nextSlot").keys()];
        expect(keys).toHaveLength(1);
        expect(keys[0]).not.toContain("secret-token");
    });
});
