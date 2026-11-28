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

describe("RechargeClient", () => {
    it("pins the API version and sends the merchant token", async () => {
        const fetchMock = stubFetch(json({ orders: [] }));

        await settled(new RechargeClient().checkToken("tok"));

        const [url, init] = fetchMock.mock.calls[0] as unknown as [
            string,
            RequestInit,
        ];
        expect(url).toBe("https://api.rechargeapps.com/orders?limit=1");
        expect(init.headers).toMatchObject({
            "X-Recharge-Access-Token": "tok",
            "X-Recharge-Version": "2021-11",
        });
    });

    it("checks both scopes the resolver reads", async () => {
        const fetchMock = stubFetch(json({}));

        await settled(new RechargeClient().checkToken("tok"));

        expect(calledUrls(fetchMock)).toEqual([
            "https://api.rechargeapps.com/orders?limit=1",
            "https://api.rechargeapps.com/subscriptions?limit=1",
        ]);
    });

    it("rejects a token that can read orders but not subscriptions", async () => {
        stubFetchSequence(json({}), json({}, 403));

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe("unauthorized");
    });

    it.each([
        [200, "valid"],
        [401, "unauthorized"],
        [403, "unauthorized"],
        [500, "unavailable"],
    ] as const)("checks a token: HTTP %i is %s", async (status, expected) => {
        stubFetch(json({}, status));

        await expect(
            settled(new RechargeClient().checkToken("tok"))
        ).resolves.toBe(expected);
    });

    it("finds the orders of a Shopify order id", async () => {
        const fetchMock = stubFetch(
            json({ orders: [order(7, "5551234")], next_cursor: null })
        );

        const result = await new RechargeClient().findOrdersByExternalId(
            "5551234",
            "tok"
        );

        expect(result).toMatchObject({
            kind: "found",
            value: [{ id: 7, external_order_id: { ecommerce: "5551234" } }],
        });
        expect(calledUrls(fetchMock)).toEqual([
            "https://api.rechargeapps.com/orders?external_order_id=5551234&limit=250",
        ]);
    });

    it("keeps only the orders that belong to the asked Shopify order", async () => {
        stubFetch(
            json({
                orders: [order(9, "999"), order(8, "5551234"), order(7, null)],
            })
        );

        const result = await new RechargeClient().findOrdersByExternalId(
            "5551234",
            "tok"
        );

        expect(result).toMatchObject({ kind: "found", value: [{ id: 8 }] });
    });

    it("reports unrelated orders only, from a filter Recharge ignored, as missing", async () => {
        stubFetch(json({ orders: [order(9, "999"), order(10, "1000")] }));

        await expect(
            new RechargeClient().findOrdersByExternalId("5551234", "tok")
        ).resolves.toEqual({ kind: "missing" });
    });

    it("returns every order a split Shopify order became", async () => {
        stubFetch(json({ orders: [order(8, "5551234"), order(7, "5551234")] }));

        const result = await new RechargeClient().findOrdersByExternalId(
            "5551234",
            "tok"
        );

        expect(result).toMatchObject({
            kind: "found",
            value: [{ id: 8 }, { id: 7 }],
        });
    });

    it("reads a numeric external order id", async () => {
        stubFetch(
            json({
                orders: [{ id: 7, external_order_id: { ecommerce: 5551234 } }],
            })
        );

        await expect(
            new RechargeClient().findOrdersByExternalId("5551234", "tok")
        ).resolves.toMatchObject({ kind: "found" });
    });

    it("follows the cursor with the page size alone", async () => {
        const fetchMock = stubFetchSequence(
            json({ orders: [order(1, "other")], next_cursor: "abc" }),
            json({ orders: [order(2, "5551234")], next_cursor: "def" }),
            json({ orders: [order(3, "5551234")], next_cursor: null })
        );

        const result = await settled(
            new RechargeClient().findOrdersByExternalId("5551234", "tok")
        );

        expect(result).toMatchObject({
            kind: "found",
            value: [{ id: 2 }, { id: 3 }],
        });
        expect(calledUrls(fetchMock)).toEqual([
            "https://api.rechargeapps.com/orders?external_order_id=5551234&limit=250",
            "https://api.rechargeapps.com/orders?cursor=abc&limit=250",
            "https://api.rechargeapps.com/orders?cursor=def&limit=250",
        ]);
    });

    it("stops following cursors after a few pages", async () => {
        const page = () => json({ orders: [order(1, "x")], next_cursor: "c" });
        const fetchMock = stubFetchSequence(page(), page(), page(), page());

        await expect(
            settled(
                new RechargeClient().findOrdersByExternalId("5551234", "tok")
            )
        ).resolves.toEqual({ kind: "missing" });
        expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it("spaces the pages of one lookup", async () => {
        const fetchMock = stubFetchSequence(
            json({ orders: [], next_cursor: "abc" }),
            json({ orders: [order(2, "5551234")] })
        );

        const lookup = new RechargeClient().findOrdersByExternalId(
            "5551234",
            "tok"
        );
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(500);
        await lookup;
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("reports a throttled later page instead of a partial answer", async () => {
        stubFetchSequence(
            json({ orders: [order(2, "5551234")], next_cursor: "abc" }),
            json({}, 429)
        );

        await expect(
            settled(
                new RechargeClient().findOrdersByExternalId("5551234", "tok")
            )
        ).resolves.toEqual({ kind: "rate_limited", retryAfterMs: 2000 });
    });

    it("reports an order Recharge does not know yet as missing", async () => {
        stubFetch(json({ orders: [] }));

        await expect(
            new RechargeClient().findOrdersByExternalId("1", "tok")
        ).resolves.toEqual({ kind: "missing" });
    });

    it("reports an answer of an unexpected shape as unavailable", async () => {
        stubFetch(json({ orders: "none" }));

        await expect(
            new RechargeClient().findOrdersByExternalId("1", "tok")
        ).resolves.toEqual({ kind: "unavailable" });
    });

    it("reports a subscription of an unexpected shape as unavailable", async () => {
        stubFetch(json({ subscription: { id: { nested: true } } }));

        await expect(
            new RechargeClient().getSubscription("9", "tok")
        ).resolves.toEqual({ kind: "unavailable" });
    });

    it("reports a rejected token as unauthorized", async () => {
        stubFetch(json({ error: "nope" }, 401));

        await expect(
            new RechargeClient().findOrdersByExternalId("1", "tok")
        ).resolves.toEqual({ kind: "unauthorized" });
    });

    it("reports an unreachable Recharge as unavailable", async () => {
        stubFetch(new Error("network down"));

        await expect(
            new RechargeClient().getSubscription("9", "tok")
        ).resolves.toEqual({ kind: "unavailable" });
    });

    it("reports a throttled token with Recharge's retry delay", async () => {
        stubFetch(
            new Response("{}", {
                status: 429,
                headers: { "Retry-After": "5" },
            })
        );

        await expect(
            new RechargeClient().findOrdersByExternalId("1", "tok")
        ).resolves.toEqual({ kind: "rate_limited", retryAfterMs: 5000 });
    });

    it("waits 2 seconds on a throttled call without a retry delay", async () => {
        stubFetch(json({}, 429));

        await expect(
            new RechargeClient().getSubscription("9", "tok")
        ).resolves.toEqual({ kind: "rate_limited", retryAfterMs: 2000 });
    });

    it("reports a throttled token check as rate limited", async () => {
        stubFetch(json({}, 429));

        await expect(new RechargeClient().checkToken("tok")).resolves.toBe(
            "rate_limited"
        );
    });

    it("spaces calls on one token to stay under the leak rate", async () => {
        vi.useFakeTimers();
        const fetchMock = stubFetch(json({ orders: [] }));
        const client = new RechargeClient();

        const first = client.findOrdersByExternalId("1", "tok");
        const second = client.findOrdersByExternalId("2", "tok");
        const otherToken = client.findOrdersByExternalId("3", "other");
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

        await client.findOrdersByExternalId("1", "tok");
        await vi.advanceTimersByTimeAsync(5_000);
        await client.findOrdersByExternalId("2", "tok");
        const third = client.findOrdersByExternalId("3", "tok");
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        await vi.advanceTimersByTimeAsync(500);
        await third;
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("never keeps the raw token as a pacing key", async () => {
        stubFetch(json({ orders: [] }));
        const client = new RechargeClient();

        await client.findOrdersByExternalId("1", "secret-token");

        const keys = [...Reflect.get(client, "nextSlot").keys()];
        expect(keys).toHaveLength(1);
        expect(keys[0]).not.toContain("secret-token");
    });

    it("reads a subscription's intervals", async () => {
        stubFetch(
            json({
                subscription: {
                    id: 9,
                    order_interval_frequency: 1,
                    charge_interval_frequency: 3,
                },
            })
        );

        const result = await new RechargeClient().getSubscription("9", "tok");

        expect(result).toMatchObject({
            kind: "found",
            value: { charge_interval_frequency: 3 },
        });
    });
});
