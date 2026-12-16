import { createHash } from "node:crypto";
import { log } from "@backend-infrastructure/external/logger";
import { t } from "@backend-utils";
import { getSchemaValidator, type Static, type TSchema } from "elysia";

const RECHARGE_URL = "https://api.rechargeapps.com";
const RECHARGE_API_VERSION = "2021-11";
const TIMEOUT_MS = 8_000;
/** Recharge leaks 2 calls per second from a 40-call bucket per token. */
const MIN_CALL_INTERVAL_MS = 500;
/** Recharge asks for at least 2 seconds before retrying a throttled call. */
const DEFAULT_RETRY_AFTER_MS = 2_000;
const PAGE_SIZE = 250;
/** Recharge caps the `external_order_ids` filter at 100 values. */
const MAX_IDS_PER_LOOKUP = 100;
/** Bounds a lookup whose filter is ignored and returns the whole store. */
const MAX_PAGES = 4;

const RechargeId = t.Union([t.Number(), t.String()]);

const Interval = t.Optional(t.Nullable(t.Union([t.Number(), t.String()])));

const RechargeSubscriptionSchema = t.Object(
    {
        id: RechargeId,
        order_interval_frequency: Interval,
        charge_interval_frequency: Interval,
    },
    { additionalProperties: true }
);

const RechargeOrderSchema = t.Object(
    {
        id: RechargeId,
        type: t.Optional(t.Nullable(t.String())),
        is_prepaid: t.Optional(t.Nullable(t.Boolean())),
        subtotal_price: t.Optional(t.Nullable(t.String())),
        currency: t.Optional(t.Nullable(t.String())),
        processed_at: t.Optional(t.Nullable(t.String())),
        scheduled_at: t.Optional(t.Nullable(t.String())),
        charge: t.Optional(
            t.Nullable(t.Object({ id: t.Optional(t.Nullable(RechargeId)) }))
        ),
        external_order_id: t.Optional(
            t.Nullable(
                t.Object({ ecommerce: t.Optional(t.Nullable(RechargeId)) })
            )
        ),
        line_items: t.Optional(
            t.Nullable(
                t.Array(
                    t.Object({
                        purchase_item_id: t.Optional(t.Nullable(RechargeId)),
                        purchase_item_type: t.Optional(t.Nullable(t.String())),
                    })
                )
            )
        ),
        // TODO(spike): confirm `include=subscriptions` nests the charge's subscriptions in `include.subscriptions` of each order
        include: t.Optional(
            t.Nullable(
                t.Object(
                    {
                        subscriptions: t.Optional(
                            t.Nullable(t.Array(RechargeSubscriptionSchema))
                        ),
                    },
                    { additionalProperties: true }
                )
            )
        ),
    },
    { additionalProperties: true }
);

const OrderPageSchema = t.Object(
    {
        orders: t.Array(RechargeOrderSchema),
        next_cursor: t.Optional(t.Nullable(t.String())),
    },
    { additionalProperties: true }
);

const TokenScopesSchema = t.Object(
    { scopes: t.Array(t.String()) },
    { additionalProperties: true }
);

/** The live API sends the fields bare; the docs' example wraps them in `token_information`. */
const TokenInformationSchema = t.Union([
    TokenScopesSchema,
    t.Object(
        { token_information: TokenScopesSchema },
        { additionalProperties: true }
    ),
]);

export type RechargeOrder = Static<typeof RechargeOrderSchema>;
export type RechargeSubscription = Static<typeof RechargeSubscriptionSchema>;

/** `truncated`: the page budget or the run's deadline ended the lookup with pages left, so no answer is complete. */
export type RechargeLookup<T> =
    | { kind: "found"; value: T }
    | { kind: "unauthorized" }
    | { kind: "rate_limited"; retryAfterMs: number }
    | { kind: "unavailable" }
    | { kind: "truncated" };

/** Lent by the caller to every request of a lookup: its deadline, and a count of the requests made. */
export type RechargeCallScope = {
    readonly signal?: AbortSignal;
    requests: number;
};

export type RechargeTokenCheck =
    | "valid"
    | "unauthorized"
    | "rate_limited"
    | "unavailable";

type Parser<T> = (value: unknown) => T | null;

function parserOf<S extends TSchema>(schema: S): Parser<Static<S>> {
    const validator = getSchemaValidator(schema);
    return (value) => {
        const parsed = validator.safeParse(value);
        return parsed.success ? (parsed.data as Static<S>) : null;
    };
}

const parseOrderPage = parserOf(OrderPageSchema);
const parseTokenInformation = parserOf(TokenInformationSchema);

const REQUIRED_SCOPES = ["read_orders", "read_subscriptions"];

/** Recharge does not document `Retry-After`: honoured when it asks for longer, as seconds or as a date. */
function retryAfterMs(response: Response): number {
    const header = response.headers.get("Retry-After")?.trim();
    if (!header) return DEFAULT_RETRY_AFTER_MS;
    const seconds = Number(header);
    const asked = Number.isFinite(seconds)
        ? seconds * 1000
        : Date.parse(header) - Date.now();
    return Number.isNaN(asked)
        ? DEFAULT_RETRY_AFTER_MS
        : Math.max(asked, DEFAULT_RETRY_AFTER_MS);
}

/** Top-level key names of a body we could not read: never its values, which carry customer data. */
function bodyKeys(body: unknown): string[] | string {
    if (body === null) return "null";
    if (typeof body !== "object") return typeof body;
    return Array.isArray(body) ? "array" : Object.keys(body);
}

const wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Recharge API v2 (`2021-11`), read-only, authenticated by the merchant's own token. */
export class RechargeClient {
    /** Next free call slot per token hash, so one process stays under the leak rate. */
    private readonly nextSlot = new Map<string, number>();

    /** Whether the token holds both scopes the resolver reads: `read_orders` and `read_subscriptions`. */
    async checkToken(token: string): Promise<RechargeTokenCheck> {
        const info = await this.read(
            "/token_information",
            token,
            parseTokenInformation
        );
        if (info.kind !== "found") {
            return info.kind === "unauthorized" || info.kind === "rate_limited"
                ? info.kind
                : "unavailable";
        }
        const { scopes } =
            "token_information" in info.value
                ? info.value.token_information
                : info.value;
        if (REQUIRED_SCOPES.every((scope) => scopes.includes(scope))) {
            return "valid";
        }
        log.warn({ scopes }, "Recharge token lacks a required scope");
        return "unauthorized";
    }

    /**
     * Every order Recharge holds for each Shopify order id, keyed by that id. A
     * Shopify order can be split into several Recharge orders, and only those
     * whose own `external_order_id` matches count: a filter Recharge ignores
     * must not hand back somebody else's order. An id Recharge does not know is absent.
     */
    async findOrdersByExternalIds(
        externalOrderIds: string[],
        token: string,
        scope: RechargeCallScope = { requests: 0 }
    ): Promise<RechargeLookup<Map<string, RechargeOrder[]>>> {
        const ids = [...new Set(externalOrderIds)];
        const matches = new Map<string, RechargeOrder[]>();
        for (let start = 0; start < ids.length; start += MAX_IDS_PER_LOOKUP) {
            const chunk = new Set(ids.slice(start, start + MAX_IDS_PER_LOOKUP));
            const orders = await this.readAllPages(
                new URLSearchParams({
                    external_order_ids: [...chunk].join(","),
                    include: "subscriptions",
                    limit: String(PAGE_SIZE),
                }),
                token,
                scope
            );
            if (orders.kind !== "found") return orders;
            for (const order of orders.value) {
                const id = String(order.external_order_id?.ecommerce ?? "");
                if (!chunk.has(id)) continue;
                matches.set(id, [...(matches.get(id) ?? []), order]);
            }
        }
        return { kind: "found", value: matches };
    }

    /** Every order of one charge: the order it was paid with and, for a prepaid charge, its shipments. */
    async findOrdersByChargeId(
        chargeId: string,
        token: string,
        scope: RechargeCallScope = { requests: 0 }
    ): Promise<RechargeLookup<RechargeOrder[]>> {
        const orders = await this.readAllPages(
            new URLSearchParams({
                charge_id: chargeId,
                include: "subscriptions",
                limit: String(PAGE_SIZE),
            }),
            token,
            scope
        );
        if (orders.kind !== "found") return orders;
        // A filter Recharge ignored would list other charges' orders: no sibling set can be trusted then.
        if (
            orders.value.some((order) => String(order.charge?.id) !== chargeId)
        ) {
            log.warn({ chargeId }, "Recharge listed orders of another charge");
            return { kind: "unavailable" };
        }
        return orders;
    }

    /** Every page of an order listing, or `truncated` when a cursor is left once the pages or the deadline run out. */
    private async readAllPages(
        query: URLSearchParams,
        token: string,
        scope: RechargeCallScope
    ): Promise<RechargeLookup<RechargeOrder[]>> {
        const orders: RechargeOrder[] = [];
        let next = query;
        for (let page = 0; page < MAX_PAGES; page++) {
            if (scope.signal?.aborted) break;
            const result = await this.read(
                `/orders?${next}`,
                token,
                parseOrderPage,
                scope
            );
            if (result.kind === "unavailable" && scope.signal?.aborted) break;
            if (result.kind !== "found") return result;

            orders.push(...result.value.orders);
            const cursor = result.value.next_cursor;
            if (!cursor) return { kind: "found", value: orders };
            // A cursor request accepts nothing but `limit` beside it.
            next = new URLSearchParams({ cursor, limit: String(PAGE_SIZE) });
        }
        log.warn(
            { pages: MAX_PAGES, aborted: scope.signal?.aborted ?? false },
            "Recharge lookup truncated"
        );
        return { kind: "truncated" };
    }

    private async read<T>(
        path: string,
        token: string,
        parse: Parser<T>,
        scope: RechargeCallScope = { requests: 0 }
    ): Promise<RechargeLookup<T>> {
        const response = await this.get(path, token, scope);
        if (!response) return { kind: "unavailable" };
        if (response.status === 401 || response.status === 403) {
            return { kind: "unauthorized" };
        }
        if (response.status === 429) {
            return {
                kind: "rate_limited",
                retryAfterMs: retryAfterMs(response),
            };
        }
        if (!response.ok) {
            log.warn({ status: response.status, path }, "Recharge call failed");
            return { kind: "unavailable" };
        }
        const body: unknown = await response.json().catch(() => null);
        const value = parse(body);
        if (!value) {
            log.warn(
                { path, keys: bodyKeys(body) },
                "Recharge answered with an unexpected shape"
            );
            return { kind: "unavailable" };
        }
        return { kind: "found", value };
    }

    private async throttle(token: string): Promise<void> {
        const now = Date.now();
        for (const [key, next] of this.nextSlot) {
            if (next <= now) this.nextSlot.delete(key);
        }
        const key = createHash("sha256").update(token).digest("hex");
        const slot = Math.max(now, this.nextSlot.get(key) ?? 0);
        this.nextSlot.set(key, slot + MIN_CALL_INTERVAL_MS);
        if (slot > now) await wait(slot - now);
    }

    private async get(
        path: string,
        token: string,
        scope: RechargeCallScope
    ): Promise<Response | null> {
        await this.throttle(token);
        scope.requests += 1;
        const timeout = AbortSignal.timeout(TIMEOUT_MS);
        return fetch(`${RECHARGE_URL}${path}`, {
            headers: {
                "X-Recharge-Access-Token": token,
                "X-Recharge-Version": RECHARGE_API_VERSION,
                Accept: "application/json",
            },
            signal: scope.signal
                ? AbortSignal.any([timeout, scope.signal])
                : timeout,
        }).catch((err: unknown) => {
            log.warn({ err }, "Recharge unreachable");
            return null;
        });
    }
}
