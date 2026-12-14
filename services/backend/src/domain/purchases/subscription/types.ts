import type { SubscriptionProvider } from "../schemas";

export const OUTAGE_GRACE_DAYS = 7;
/** How long orders wait on a down or disconnected provider before they are given up. */
export const OUTAGE_GRACE_MS = OUTAGE_GRACE_DAYS * 24 * 60 * 60 * 1000;

type SubscriptionResolutionState = "pending" | "resolved" | "unresolved";

type SubscriptionOrderKind =
    | "none"
    | "checkout"
    | "renewal"
    | "prepaid_shipment";

/**
 * Why an order is awaiting the provider: a selling plan alone, or a signal that
 * it may be a renewal (renewal source, provider note, known subscriber).
 */
export type SubscriptionCandidate = "selling_plan" | "possible_renewal";

/**
 * Why an order was given up, one per give-up path, or, for a pending order,
 * `currency_mismatch`: the provider's amount is in another currency than the
 * order's, or in none, and the order waits until an operator clears `reason`.
 * `rewarded_as_purchase`: a subscription order whose purchase reward was earned first.
 */
export type SubscriptionResolutionReason =
    | "provider_unknown"
    | "provider_incomplete"
    | "provider_unavailable"
    | "provider_throttled"
    | "provider_auth"
    | "provider_disconnected"
    | "resolution_error"
    | "unclaimed"
    | "unattributed"
    | "missing_webhook"
    | "rewarded_as_purchase"
    | "currency_mismatch";

/** Resolution state and result of one order, stored on `purchases.subscription`. */
export type PurchaseSubscription = {
    state: SubscriptionResolutionState;
    attempts: number;
    nextAttemptAt: string | null;
    candidate?: SubscriptionCandidate;
    reason?: SubscriptionResolutionReason;
    /** Both sides of a `currency_mismatch`, for the operator. */
    currencies?: { provider: string | null; order: string };
    kind?: SubscriptionOrderKind;
    providerSubscriptionIds?: string[];
    chargeIds?: string[];
    cyclesCovered?: number;
    merchandiseAmount?: number;
};

export type ResolvedSubscriptionOrder = {
    kind: SubscriptionOrderKind;
    providerSubscriptionIds: string[];
    /** Provider charges the order was paid by, to tell a prepaid shipment from a new payment. */
    chargeIds: string[];
    cyclesCovered: number;
    /** Product subtotal after discounts, in the order currency. */
    merchandiseAmount: number;
};

export type TokenCheck =
    | "valid"
    | "unauthorized"
    | "rate_limited"
    | "unavailable";

export type SubscriptionOrderRef = {
    externalId: string;
    currencyCode: string;
    /** Whether another order already counted a payment for this provider charge. */
    isChargeCounted(chargeId: string): Promise<boolean>;
};

/**
 * The provider's answer on one order. `unknown`: it does not know the order
 * yet. `incomplete`: it answered without what the classification needs.
 */
export type SubscriptionAnswer =
    | { outcome: "resolved"; order: ResolvedSubscriptionOrder }
    | { outcome: "unknown" }
    | { outcome: "incomplete" }
    | {
          outcome: "currency_mismatch";
          providerCurrency: string | null;
          orderCurrency: string;
      };

/** Shared by every provider call of one resolution run: the run's deadline, and the count of requests made. */
export type SubscriptionLookupScope = {
    readonly signal?: AbortSignal;
    requests: number;
};

/** One implementation per provider. */
export type SubscriptionResolver = {
    readonly provider: SubscriptionProvider;
    verifyToken(token: string): Promise<TokenCheck>;
    /** One answer per order, keyed by its external id; a provider failure rejects the whole batch. */
    resolveBatch(
        orders: SubscriptionOrderRef[],
        token: string,
        scope: SubscriptionLookupScope
    ): Promise<Map<string, SubscriptionAnswer>>;
};

export type SubscriptionConnectionError = {
    at: string;
};

export type SubscriptionStatus = {
    provider: SubscriptionProvider | null;
    lastError: SubscriptionConnectionError | null;
    /** Set after an explicit disconnect, while `provider` already reads `null`. */
    disconnectedAt: string | null;
};

/** The connection status plus the orders waiting on it, for the dashboard. */
export type SubscriptionStatusDetail = SubscriptionStatus & {
    graceDays: number;
    pendingOrders: number;
    oldestPendingAt: string | null;
};

/** Raised by a resolver when the provider rejects the stored credentials. */
export class SubscriptionAuthError extends Error {
    constructor() {
        super("Subscription provider rejected the stored credentials");
        this.name = "SubscriptionAuthError";
    }
}

/** Raised by a resolver when the provider cannot be reached or answers with a server error. */
export class SubscriptionUnavailableError extends Error {
    constructor() {
        super("Subscription provider is unavailable");
        this.name = "SubscriptionUnavailableError";
    }
}

/** Raised by a resolver when the provider throttles the merchant's token. */
export class SubscriptionRateLimitError extends Error {
    constructor(readonly retryAfterMs: number) {
        super("Subscription provider throttled the merchant's token");
        this.name = "SubscriptionRateLimitError";
    }
}
