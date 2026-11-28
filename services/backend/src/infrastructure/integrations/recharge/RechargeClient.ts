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
/** Bounds a lookup whose `external_order_id` filter is ignored and returns the whole store. */
const MAX_PAGES = 4;

const RechargeId = t.Union([t.Number(), t.String()]);

const RechargeOrderSchema = t.Object(
    {
        id: RechargeId,
        type: t.Optional(t.Nullable(t.String())),
        is_prepaid: t.Optional(t.Nullable(t.Boolean())),
        subtotal_price: t.Optional(t.Nullable(t.String())),
        currency: t.Optional(t.Nullable(t.String())),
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

const Interval = t.Optional(t.Nullable(t.Union([t.Number(), t.String()])));

const SubscriptionBodySchema = t.Object(
    {
        subscription: t.Optional(
            t.Object(
                {
                    id: RechargeId,
                    order_interval_frequency: Interval,
                    charge_interval_frequency: Interval,
                },
                { additionalProperties: true }
            )
        ),
    },
    { additionalProperties: true }
);

export type RechargeOrder = Static<typeof RechargeOrderSchema>;
type RechargeSubscription = NonNullable<
    Static<typeof SubscriptionBodySchema>["subscription"]
>;

export type RechargeLookup<T> =
    | { kind: "found"; value: T }
    | { kind: "missing" }
    | { kind: "unauthorized" }
    | { kind: "rate_limited"; retryAfterMs: number }
    | { kind: "unavailable" };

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
const parseSubscriptionBody = parserOf(SubscriptionBodySchema);

/** Scopes the resolver needs: one cheap call per scope. */
const TOKEN_CHECK_PATHS = ["/orders?limit=1", "/subscriptions?limit=1"];

function retryAfterMs(response: Response): number {
    const seconds = Number(response.headers.get("Retry-After"));
    return Number.isFinite(seconds) && seconds > 0
        ? seconds * 1000
        : DEFAULT_RETRY_AFTER_MS;
}

const wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Recharge API v2 (`2021-11`), read-only, authenticated by the merchant's own token. */
export class RechargeClient {
    /** Next free call slot per token hash, so one process stays under the leak rate. */
    private readonly nextSlot = new Map<string, number>();

    /** Whether the token holds both scopes the resolver reads: `read_orders` and `read_subscriptions`. */
    async checkToken(token: string): Promise<RechargeTokenCheck> {
        for (const path of TOKEN_CHECK_PATHS) {
            const response = await this.get(path, token);
            if (!response) return "unavailable";
            if (response.status === 401 || response.status === 403) {
                return "unauthorized";
            }
            if (response.status === 429) return "rate_limited";
            if (!response.ok) return "unavailable";
        }
        return "valid";
    }

    /**
     * Every order Recharge holds for one Shopify order, across cursor pages. A
     * Shopify order can be split into several Recharge orders, and only those
     * whose own `external_order_id` matches count: a filter Recharge ignores
     * must not hand back somebody else's order.
     */
    async findOrdersByExternalId(
        externalOrderId: string,
        token: string
    ): Promise<RechargeLookup<RechargeOrder[]>> {
        const matches: RechargeOrder[] = [];
        let query = new URLSearchParams({
            external_order_id: externalOrderId,
            limit: String(PAGE_SIZE),
        });
        for (let page = 0; page < MAX_PAGES; page++) {
            const result = await this.read(
                `/orders?${query}`,
                token,
                parseOrderPage
            );
            if (result.kind === "missing") break;
            if (result.kind !== "found") return result;

            matches.push(
                ...result.value.orders.filter(
                    (order) =>
                        String(order.external_order_id?.ecommerce ?? "") ===
                        externalOrderId
                )
            );
            const cursor = result.value.next_cursor;
            if (!cursor) break;
            // A cursor request accepts nothing but `limit` beside it.
            query = new URLSearchParams({
                cursor,
                limit: String(PAGE_SIZE),
            });
        }
        return matches.length > 0
            ? { kind: "found", value: matches }
            : { kind: "missing" };
    }

    async getSubscription(
        subscriptionId: string,
        token: string
    ): Promise<RechargeLookup<RechargeSubscription>> {
        const body = await this.read(
            `/subscriptions/${encodeURIComponent(subscriptionId)}`,
            token,
            parseSubscriptionBody
        );
        if (body.kind !== "found") return body;
        return body.value.subscription
            ? { kind: "found", value: body.value.subscription }
            : { kind: "missing" };
    }

    private async read<T>(
        path: string,
        token: string,
        parse: Parser<T>
    ): Promise<RechargeLookup<T>> {
        const response = await this.get(path, token);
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
        if (response.status === 404) return { kind: "missing" };
        if (!response.ok) {
            log.warn({ status: response.status, path }, "Recharge call failed");
            return { kind: "unavailable" };
        }
        const value = parse(await response.json().catch(() => null));
        if (!value) {
            log.warn({ path }, "Recharge answered with an unexpected shape");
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

    private async get(path: string, token: string): Promise<Response | null> {
        await this.throttle(token);
        return fetch(`${RECHARGE_URL}${path}`, {
            headers: {
                "X-Recharge-Access-Token": token,
                "X-Recharge-Version": RECHARGE_API_VERSION,
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        }).catch((err: unknown) => {
            log.warn({ err }, "Recharge unreachable");
            return null;
        });
    }
}
