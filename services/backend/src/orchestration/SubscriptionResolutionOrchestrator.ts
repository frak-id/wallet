import { log, productEvents } from "@backend-infrastructure";
import type {
    ConnectedProvider,
    MerchantWebhook,
    PurchaseRepository,
    PurchaseSelect,
    PurchaseSubscription,
    SubscriptionConnectionService,
} from "../domain/purchases";
import {
    AUTH_ERROR_RECHECK_MS,
    OUTAGE_GRACE_MS,
    SubscriptionAuthError,
    SubscriptionRateLimitError,
    SubscriptionUnavailableError,
} from "../domain/purchases";
import type {
    ResolvedSubscriptionOrder,
    SubscriptionAnswer,
    SubscriptionLookupScope,
    SubscriptionOrderRef,
    SubscriptionResolutionReason,
} from "../domain/purchases/subscription/types";
import type { AssetLogRepository } from "../domain/rewards/repositories/AssetLogRepository";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import type { PurchasePayload } from "../domain/rewards/types";
import type { PurchaseInteractionCreator } from "./PurchaseInteractionCreator";
import { writeInteractionSubscription } from "./writeInteractionSubscription";

/** How long a working provider may keep answering "unknown" before the order is given up. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;
const BACKOFF_BASE_MS = 60 * 1000;
const BACKOFF_CAP_MS = 2 * 60 * 60 * 1000;
const RUN_BUDGET_MS = 45 * 1000;
/** A webhook with more due orders than this is drained gently, so a reconnect does not exhaust its token's request rate. */
const BACKLOG_THRESHOLD = 50;
const BACKLOG_PER_WEBHOOK = 10;

/**
 * `skipped`: no reward can follow from the order yet, so the provider was not
 * asked. `throttled`: the provider rate-limited the token, the order stays due.
 * `held`: the order stays pending until an operator clears its reason.
 */
type ResolutionOutcome =
    | "resolved"
    | "retry"
    | "unresolved"
    | "skipped"
    | "throttled"
    | "held";

type ResolutionBatchResult = Record<ResolutionOutcome, number> & {
    dropped: number;
};

/** What stops the rest of a webhook's orders from being sent to the provider in this run. */
type BlockingAnswer = "auth" | "disconnected" | "unavailable";
type WebhookBlock = "throttled" | BlockingAnswer;

type Connection = ConnectedProvider | "auth_error" | "unavailable" | null;

/** `window` is the order's age at which it is given up, for `reason`; `delayMs` overrides the backoff. */
type RetryPolicy = {
    window: number;
    spendAttempt: boolean;
    delayMs?: number;
    reason: SubscriptionResolutionReason;
};

/** The provider is working and does not know the order yet. */
const PROVIDER_UNKNOWN: RetryPolicy = {
    window: GIVE_UP_AFTER_MS,
    spendAttempt: true,
    reason: "provider_unknown",
};
/** The provider answered without what the classification needs: a fix on its side may take days. */
const PROVIDER_INCOMPLETE: RetryPolicy = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: true,
    reason: "provider_incomplete",
};
/** Something other than the provider's answer kept the order from being classified. */
const OUTAGE_BACKOFF = { window: OUTAGE_GRACE_MS, spendAttempt: true } as const;
const RESOLUTION_FAILED: RetryPolicy = {
    ...OUTAGE_BACKOFF,
    reason: "resolution_error",
};
const UNCLAIMED: RetryPolicy = { ...OUTAGE_BACKOFF, reason: "unclaimed" };
const UNATTRIBUTED: RetryPolicy = { ...OUTAGE_BACKOFF, reason: "unattributed" };
/** The token is rejected or gone: no attempt is spent, and the order is not rewritten every minute. */
const PROVIDER_DOWN = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: false,
    delayMs: AUTH_ERROR_RECHECK_MS,
} as const;
/** The provider or the connection check failed for now: a short blip must not delay healthy orders by minutes. */
const PROVIDER_UNAVAILABLE: RetryPolicy = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: false,
    delayMs: BACKOFF_BASE_MS,
    reason: "provider_unavailable",
};
/** The provider throttled the token: no attempt is spent, and its own delay applies. */
const PROVIDER_THROTTLED: RetryPolicy = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: false,
    reason: "provider_throttled",
};

/** What `ask` could not classify an order for, and the policy to retry it under. */
const RETRY_POLICIES = {
    unknown: PROVIDER_UNKNOWN,
    incomplete: PROVIDER_INCOMPLETE,
    failed: RESOLUTION_FAILED,
    auth: { ...PROVIDER_DOWN, reason: "provider_auth" },
    disconnected: { ...PROVIDER_DOWN, reason: "provider_disconnected" },
    unavailable: PROVIDER_UNAVAILABLE,
} as const satisfies Record<string, RetryPolicy>;

/** What a run did beyond its outcome counts, for its closing log. */
type RunStats = {
    resolvedByKind: Partial<Record<ResolvedSubscriptionOrder["kind"], number>>;
    givenUpByReason: Partial<Record<SubscriptionResolutionReason, number>>;
};

/** What the give-up log needs of an order. */
type GivenUpOrder = Pick<
    PurchaseSelect,
    "id" | "webhookId" | "externalId" | "createdAt" | "subscription"
>;

/** What `apply` did. `rewarded`: the order earned a purchase reward before its signal. */
type Application = "applied" | "unattributed" | "rewarded";

/** What the order's interaction did with a subscription state. */
type InteractionUpdate = "absent" | "written" | "rewarded";

/** Per-run state: webhook blocks and memoised lookups shared by the batch's orders. */
type RunContext = {
    now: Date;
    stats: RunStats;
    lookups: SubscriptionLookupScope;
    /** The provider's answers on a webhook's due orders, asked once, on its first order. */
    answers: Map<number, Promise<Map<string, SubscriptionAnswer>>>;
    webhooks: Map<number, MerchantWebhook>;
    remaining: Map<number, PurchaseSelect[]>;
    blocked: Map<number, WebhookBlock>;
    /** Orders a throttled webhook gave up on, whichever order's turn hit the throttle. */
    givenUpThrottled: Set<string>;
    connections: Map<number, Promise<Connection>>;
    linked: Map<string, Promise<PurchaseSelect[]>>;
    plans: Map<string, Promise<boolean>>;
};

function isPastWindow(
    purchase: PurchaseSelect,
    now: Date,
    policy: RetryPolicy
): boolean {
    return (
        now.getTime() - (purchase.createdAt ?? now).getTime() >= policy.window
    );
}

function backoffMs(attempts: number): number {
    return Math.min(
        BACKOFF_CAP_MS,
        BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1)
    );
}

function unresolvedFrom(
    pending: PurchaseSubscription | null,
    reason: SubscriptionResolutionReason
): PurchaseSubscription {
    return {
        state: "unresolved",
        attempts: pending?.attempts ?? 0,
        nextAttemptAt: null,
        ...(pending?.candidate ? { candidate: pending.candidate } : {}),
        reason,
    };
}

function increment<K extends string>(
    counts: Partial<Record<K, number>>,
    key: K
): void {
    counts[key] = (counts[key] ?? 0) + 1;
}

/** One warning per order given up, under a stable message a log query can count by `reason`. */
function recordGiveUp(
    stats: RunStats,
    now: Date,
    order: GivenUpOrder,
    merchantId: string | null,
    reason: SubscriptionResolutionReason
): void {
    increment(stats.givenUpByReason, reason);
    log.warn(
        {
            merchantId,
            webhookId: order.webhookId,
            purchaseId: order.id,
            orderId: order.externalId,
            candidate: order.subscription?.candidate ?? null,
            reason,
            attempts: order.subscription?.attempts ?? 0,
            ageMs: order.createdAt
                ? now.getTime() - order.createdAt.getTime()
                : null,
        },
        "Subscription order given up"
    );
}

function groupByWebhook(
    batch: PurchaseSelect[]
): Map<number, PurchaseSelect[]> {
    const groups = new Map<number, PurchaseSelect[]>();
    for (const purchase of batch) {
        const group = groups.get(purchase.webhookId) ?? [];
        group.push(purchase);
        groups.set(purchase.webhookId, group);
    }
    return groups;
}

function memoise<K, T>(
    cache: Map<K, Promise<T>>,
    key: K,
    load: () => Promise<T>
): Promise<T> {
    const cached = cache.get(key);
    if (cached) return cached;
    const loading = load();
    cache.set(key, loading);
    return loading;
}

/**
 * Classifies pending subscription orders with the merchant's provider and
 * applies the answer to the order's interaction, creating one for a renewal.
 */
export class SubscriptionResolutionOrchestrator {
    constructor(
        private readonly purchaseRepository: PurchaseRepository,
        private readonly connectionService: SubscriptionConnectionService,
        private readonly interactionLogRepository: InteractionLogRepository,
        private readonly purchaseInteractionCreator: PurchaseInteractionCreator,
        private readonly assetLogRepository: AssetLogRepository
    ) {}

    async resolveDue(options: {
        limit: number;
    }): Promise<ResolutionBatchResult> {
        const now = new Date();
        const deadline = now.getTime() + RUN_BUDGET_MS;
        const stats: RunStats = { resolvedByKind: {}, givenUpByReason: {} };
        const lookups: SubscriptionLookupScope = {
            signal: AbortSignal.timeout(RUN_BUDGET_MS),
            requests: 0,
        };
        const result: ResolutionBatchResult = {
            resolved: 0,
            retry: 0,
            unresolved: 0,
            skipped: 0,
            throttled: 0,
            held: 0,
            dropped: await this.dropUnclaimed(now, stats),
        };
        const due =
            await this.purchaseRepository.findDueSubscriptionResolutions(
                now,
                options.limit,
                Math.max(1, Math.ceil(options.limit / 2)),
                { above: BACKLOG_THRESHOLD, perWebhook: BACKLOG_PER_WEBHOOK }
            );
        const processed =
            due.length > 0
                ? await this.processDue(due, result, {
                      now,
                      deadline,
                      stats,
                      lookups,
                  })
                : 0;
        log.info(
            {
                selected: due.length,
                ...result,
                resolvedByKind: stats.resolvedByKind,
                givenUpByReason: stats.givenUpByReason,
                providerCalls: lookups.requests,
                elapsedMs: Date.now() - now.getTime(),
                budgetExhausted: processed < due.length,
            },
            "Subscription resolution run completed"
        );
        return result;
    }

    /** Processes the due orders oldest first until the run budget is spent; returns how many it reached. */
    private async processDue(
        due: PurchaseSelect[],
        result: ResolutionBatchResult,
        run: Pick<RunContext, "now" | "stats" | "lookups"> & {
            deadline: number;
        }
    ): Promise<number> {
        const context: RunContext = {
            now: run.now,
            stats: run.stats,
            lookups: run.lookups,
            answers: new Map(),
            webhooks: new Map(
                (
                    await this.purchaseRepository.findWebhooksByIds([
                        ...new Set(due.map((purchase) => purchase.webhookId)),
                    ])
                ).map((webhook) => [webhook.id, webhook])
            ),
            remaining: groupByWebhook(due),
            blocked: new Map(),
            givenUpThrottled: new Set(),
            connections: new Map(),
            linked: new Map(),
            plans: new Map(),
        };
        let processed = 0;
        for (const purchase of due) {
            if (Date.now() >= run.deadline) break;
            context.remaining.get(purchase.webhookId)?.shift();
            const outcome = await this.processOne(purchase, context);
            const givenUp =
                outcome === "throttled" &&
                context.givenUpThrottled.has(purchase.id);
            result[givenUp ? "unresolved" : outcome]++;
            processed++;
        }
        return processed;
    }

    /** A merchant whose connection is down keeps its unclaimed orders for the grace window, so a late claim can still reach them. */
    private async dropUnclaimed(now: Date, stats: RunStats): Promise<number> {
        const cutoff = new Date(now.getTime() - GIVE_UP_AFTER_MS);
        const staleIds =
            await this.purchaseRepository.findWebhookIdsWithUnclaimedSubscriptions(
                cutoff
            );
        const stale =
            staleIds.length > 0
                ? await this.purchaseRepository.findWebhooksByIds(staleIds)
                : [];
        const down = stale
            .filter(
                (webhook) => !this.connectionService.isConnectionUsable(webhook)
            )
            .map((webhook) => webhook.id);
        const dropped =
            await this.purchaseRepository.dropUnclaimedSubscriptions(cutoff, {
                except: down,
            });
        if (down.length > 0) {
            dropped.push(
                ...(await this.purchaseRepository.dropUnclaimedSubscriptions(
                    new Date(now.getTime() - OUTAGE_GRACE_MS),
                    { only: down }
                ))
            );
        }
        const merchants = new Map(
            stale.map((webhook) => [webhook.id, webhook.merchantId])
        );
        for (const order of dropped) {
            recordGiveUp(
                stats,
                now,
                order,
                merchants.get(order.webhookId) ?? null,
                "unclaimed"
            );
        }
        return dropped.length;
    }

    private async processOne(
        purchase: PurchaseSelect,
        context: RunContext
    ): Promise<ResolutionOutcome> {
        const webhook = context.webhooks.get(purchase.webhookId);
        try {
            const block = context.blocked.get(purchase.webhookId);
            if (block === "throttled") return "throttled";
            if (block && webhook && purchase.subscription) {
                const policy = RETRY_POLICIES[block];
                // `blockWebhook` already pushed back every order young enough to wait.
                if (!isPastWindow(purchase, context.now, policy)) {
                    return "skipped";
                }
                return await this.retryOrGiveUp(
                    purchase,
                    webhook,
                    purchase.subscription,
                    context,
                    policy
                );
            }
            return await this.resolveOne(purchase, webhook, context);
        } catch (err) {
            log.error(
                { err, purchaseId: purchase.id },
                "Subscription resolution failed"
            );
            return this.recover(purchase, webhook, context);
        }
    }

    /** A failing order must still age toward the give-up, or it would sit at the head of the queue forever. */
    private async recover(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook | undefined,
        context: RunContext
    ): Promise<ResolutionOutcome> {
        try {
            if (!(webhook && purchase.subscription)) {
                await this.markUnresolved(purchase, context);
                return "unresolved";
            }
            return await this.retryOrGiveUp(
                purchase,
                webhook,
                purchase.subscription,
                context,
                RESOLUTION_FAILED
            );
        } catch (err) {
            log.error(
                { err, purchaseId: purchase.id },
                "Subscription resolution recovery failed"
            );
            return "retry";
        }
    }

    private async resolveOne(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook | undefined,
        context: RunContext
    ): Promise<ResolutionOutcome> {
        const pending = purchase.subscription;
        if (!pending) return "unresolved";
        if (!webhook) {
            await this.markUnresolved(purchase, context);
            return "unresolved";
        }

        if (!(await this.canEarn(purchase, webhook, context))) {
            const outcome = await this.retryOrGiveUp(
                purchase,
                webhook,
                pending,
                context,
                UNCLAIMED
            );
            return outcome === "retry" ? "skipped" : outcome;
        }

        const answer = await this.ask(purchase, webhook, context);
        if (answer === "throttled") return "throttled";
        if (
            typeof answer !== "string" &&
            answer.outcome === "currency_mismatch"
        ) {
            return this.holdForCurrency(purchase, webhook, pending, answer);
        }
        if (typeof answer === "string" || answer.outcome !== "resolved") {
            return this.retryOrGiveUp(
                purchase,
                webhook,
                pending,
                context,
                RETRY_POLICIES[
                    typeof answer === "string" ? answer : answer.outcome
                ]
            );
        }

        return this.settle(purchase, webhook, pending, answer.order, context);
    }

    /** The reward is written before the order leaves the queue; `apply` is idempotent. */
    private async settle(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription,
        order: ResolvedSubscriptionOrder,
        context: RunContext
    ): Promise<ResolutionOutcome> {
        const resolved: PurchaseSubscription = {
            state: "resolved",
            attempts: pending.attempts,
            nextAttemptAt: null,
            kind: order.kind,
            providerSubscriptionIds: order.providerSubscriptionIds,
            chargeIds: order.chargeIds,
            cyclesCovered: order.cyclesCovered,
            merchandiseAmount: order.merchandiseAmount,
        };
        const application = await this.apply(
            purchase,
            webhook,
            resolved,
            context
        );
        if (application === "rewarded") {
            return this.keepPurchaseReward(purchase, webhook, pending, context);
        }
        if (application === "unattributed") {
            // Only a renewal is unattributed. The provider confirmed it, so giving up must withhold the reward, not pay a purchase.
            return this.retryOrGiveUp(
                purchase,
                webhook,
                { ...pending, candidate: "possible_renewal" },
                context,
                UNATTRIBUTED
            );
        }
        await this.purchaseRepository.updateSubscription(purchase.id, resolved);
        increment(context.stats.resolvedByKind, order.kind);
        if (resolved.kind !== "none") {
            this.forgetCustomer(purchase, webhook, context);
        }
        // A claim or the reward job may have set the interaction from the order as it still read pending.
        await this.updateInteraction(purchase, webhook, resolved);
        productEvents.track("subscription_order_resolved", null, {
            kind: order.kind,
            provider: webhook.subscriptionProvider ?? "unknown",
        });
        return "resolved";
    }

    /** A plan on top of the purchase reward the order already earned would pay it twice. */
    private async keepPurchaseReward(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription,
        context: RunContext
    ): Promise<"unresolved"> {
        const unresolved = unresolvedFrom(pending, "rewarded_as_purchase");
        await this.purchaseRepository.updateSubscription(
            purchase.id,
            unresolved
        );
        recordGiveUp(
            context.stats,
            context.now,
            { ...purchase, subscription: unresolved },
            webhook.merchantId,
            "rewarded_as_purchase"
        );
        return "unresolved";
    }

    /** Neither a zero amount nor a give-up: the interaction stays pending and the order leaves the queue for an operator. */
    private async holdForCurrency(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription,
        answer: Extract<SubscriptionAnswer, { outcome: "currency_mismatch" }>
    ): Promise<"held"> {
        await this.purchaseRepository.updateSubscription(purchase.id, {
            ...pending,
            nextAttemptAt: null,
            reason: "currency_mismatch",
            currencies: {
                provider: answer.providerCurrency,
                order: answer.orderCurrency,
            },
        });
        log.warn(
            {
                merchantId: webhook.merchantId,
                webhookId: webhook.id,
                purchaseId: purchase.id,
                orderId: purchase.externalId,
                providerCurrency: answer.providerCurrency,
                orderCurrency: answer.orderCurrency,
            },
            "Subscription order held on a currency mismatch"
        );
        return "held";
    }

    /** A checkout resolved in this run opens the plan its customer's renewals wait on. */
    private forgetCustomer(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        context: RunContext
    ): void {
        context.linked.delete(`${webhook.id}:${purchase.externalCustomerId}`);
        if (purchase.identityGroupId) {
            context.plans.delete(
                `${webhook.merchantId}:${purchase.identityGroupId}`
            );
        }
    }

    private linkedOrders(
        webhook: MerchantWebhook,
        externalCustomerId: string,
        context: RunContext
    ): Promise<PurchaseSelect[]> {
        return memoise(
            context.linked,
            `${webhook.id}:${externalCustomerId}`,
            () =>
                this.purchaseRepository.findLinkedSubscriptionOrders({
                    webhookId: webhook.id,
                    externalCustomerId,
                })
        );
    }

    private holdsPlan(
        merchantId: string,
        group: string,
        context: RunContext
    ): Promise<boolean> {
        return memoise(context.plans, `${merchantId}:${group}`, () =>
            this.assetLogRepository.hasPlan(merchantId, group)
        );
    }

    /**
     * A linked order has an interaction a campaign may reward. An unlinked one
     * only matters as the renewal of a subscriber who holds a plan.
     */
    private async canEarn(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        context: RunContext
    ): Promise<boolean> {
        if (purchase.identityGroupId) return true;
        const linked = await this.linkedOrders(
            webhook,
            purchase.externalCustomerId,
            context
        );
        const groups = new Set(
            linked.flatMap((order) =>
                order.identityGroupId ? [order.identityGroupId] : []
            )
        );
        for (const group of groups) {
            if (await this.holdsPlan(webhook.merchantId, group, context)) {
                return true;
            }
        }
        return false;
    }

    /** Unreadable credentials are recorded on the merchant; any other failure is transient and retried. */
    private connection(
        webhook: MerchantWebhook,
        context: RunContext
    ): Promise<Connection> {
        return memoise(context.connections, webhook.id, async () => {
            try {
                if (
                    this.connectionService.hasAuthError(webhook) &&
                    !(await this.connectionService.recheckAuthError(webhook))
                ) {
                    return "auth_error";
                }
                const provider =
                    await this.connectionService.resolveProvider(webhook);
                if (provider !== "unreadable") return provider;
                await this.connectionService.recordAuthError(webhook);
                return "auth_error";
            } catch (err) {
                log.error(
                    { err, webhookId: webhook.id },
                    "Subscription connection check failed"
                );
                return "unavailable";
            }
        });
    }

    private async ask(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        context: RunContext
    ): Promise<SubscriptionAnswer | keyof typeof RETRY_POLICIES | "throttled"> {
        const connected = await this.connection(webhook, context);
        if (!connected) {
            return this.blockWebhook(webhook, "disconnected", context);
        }
        if (connected === "auth_error") {
            return this.blockWebhook(webhook, "auth", context);
        }
        if (connected === "unavailable") {
            return this.blockWebhook(webhook, "unavailable", context);
        }
        try {
            const answers = await memoise(context.answers, webhook.id, () =>
                connected.resolver.resolveBatch(
                    [
                        purchase,
                        ...(context.remaining.get(webhook.id) ?? []),
                    ].map((order) => this.orderRef(order, webhook)),
                    connected.token,
                    context.lookups
                )
            );
            return answers.get(purchase.externalId) ?? "failed";
        } catch (err) {
            return this.handleResolverError(err, purchase, webhook, context);
        }
    }

    private orderRef(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook
    ): SubscriptionOrderRef {
        return {
            externalId: purchase.externalId,
            currencyCode: purchase.currencyCode,
            isChargeCounted: (chargeId) =>
                this.purchaseRepository.hasCountedCharge({
                    webhookId: webhook.id,
                    chargeId,
                    excludePurchaseId: purchase.id,
                }),
        };
    }

    private async handleResolverError(
        err: unknown,
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        context: RunContext
    ): Promise<"failed" | BlockingAnswer | "throttled"> {
        if (err instanceof SubscriptionRateLimitError) {
            log.warn(
                { webhookId: webhook.id, retryAfterMs: err.retryAfterMs },
                "Subscription provider throttled the token"
            );
            context.blocked.set(webhook.id, "throttled");
            await this.deferThrottled(
                purchase,
                webhook,
                err.retryAfterMs,
                context
            );
            return "throttled";
        }
        if (err instanceof SubscriptionAuthError) {
            const answer = await this.blockWebhook(webhook, "auth", context);
            await this.connectionService.recordAuthError(webhook);
            return answer;
        }
        if (err instanceof SubscriptionUnavailableError) {
            log.warn({ webhookId: webhook.id }, "Subscription provider down");
            return this.blockWebhook(webhook, "unavailable", context);
        }
        log.warn({ err, purchaseId: purchase.id }, "Resolver failed");
        return "failed";
    }

    /** Pushes all of the webhook's due orders back in one write, so a down merchant's backlog cannot fill the next runs' batches. */
    private async blockWebhook(
        webhook: MerchantWebhook,
        answer: BlockingAnswer,
        context: RunContext
    ): Promise<BlockingAnswer> {
        context.blocked.set(webhook.id, answer);
        const policy = RETRY_POLICIES[answer];
        await this.purchaseRepository.deferDueSubscriptions(webhook.id, {
            now: context.now,
            until: new Date(
                context.now.getTime() + (policy.delayMs ?? BACKOFF_BASE_MS)
            ),
            createdAfter: new Date(context.now.getTime() - policy.window),
        });
        return answer;
    }

    /** Pushes the throttled order and the webhook's other batch orders back, never earlier than the provider asked. */
    private async deferThrottled(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        retryAfterMs: number,
        context: RunContext
    ): Promise<void> {
        const delayMs = Math.max(retryAfterMs, BACKOFF_BASE_MS);
        const others = context.remaining.get(purchase.webhookId) ?? [];
        context.remaining.set(purchase.webhookId, []);
        for (const order of [purchase, ...others]) {
            if (!order.subscription) continue;
            const outcome = await this.retryOrGiveUp(
                order,
                webhook,
                order.subscription,
                context,
                { ...PROVIDER_THROTTLED, delayMs }
            );
            if (outcome === "unresolved") {
                context.givenUpThrottled.add(order.id);
            }
        }
    }

    /** Orders that cannot be answered age toward the give-up, with or without a provider call. */
    private async retryOrGiveUp(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription,
        context: RunContext,
        retry: RetryPolicy
    ): Promise<"retry" | "unresolved"> {
        const attempts = pending.attempts + (retry.spendAttempt ? 1 : 0);
        if (isPastWindow(purchase, context.now, retry)) {
            await this.giveUp(
                purchase,
                webhook,
                { ...pending, attempts },
                retry.reason,
                context
            );
            return "unresolved";
        }
        // From the current time: the run may be well past its start when a delay is asked for.
        await this.purchaseRepository.updateSubscription(purchase.id, {
            ...pending,
            attempts,
            nextAttemptAt: new Date(
                Date.now() + (retry.delayMs ?? backoffMs(attempts))
            ).toISOString(),
        });
        return "retry";
    }

    private async markUnresolved(
        purchase: PurchaseSelect,
        context: RunContext
    ): Promise<void> {
        const unresolved = unresolvedFrom(
            purchase.subscription,
            "missing_webhook"
        );
        await this.purchaseRepository.updateSubscription(
            purchase.id,
            unresolved
        );
        recordGiveUp(
            context.stats,
            context.now,
            { ...purchase, subscription: unresolved },
            null,
            "missing_webhook"
        );
    }

    /** The interaction is settled before the order leaves the queue, and again once the order reads settled. */
    private async giveUp(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription,
        reason: SubscriptionResolutionReason,
        context: RunContext
    ): Promise<void> {
        const unresolved = unresolvedFrom(pending, reason);
        await this.updateInteraction(purchase, webhook, unresolved);
        await this.purchaseRepository.updateSubscription(
            purchase.id,
            unresolved
        );
        await this.updateInteraction(purchase, webhook, unresolved);
        recordGiveUp(
            context.stats,
            context.now,
            { ...purchase, subscription: unresolved },
            webhook.merchantId,
            reason
        );
    }

    private async apply(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        resolved: PurchaseSubscription,
        context: RunContext
    ): Promise<Application> {
        const update = await this.updateInteraction(
            purchase,
            webhook,
            resolved
        );
        if (update === "rewarded") return "rewarded";
        if (resolved.kind === "renewal" && update === "absent") {
            return this.createRenewalInteraction(
                purchase,
                webhook,
                resolved,
                context
            );
        }
        return "applied";
    }

    private async findInteraction(
        purchase: PurchaseSelect,
        merchantId: string
    ) {
        return this.interactionLogRepository.findPurchaseByExternalId({
            merchantId,
            externalId: purchase.externalId,
        });
    }

    /**
     * A subscription order processed as a plain purchase is reopened when it
     * earned nothing; `rewarded` when it did, and the answer cannot be applied.
     */
    private async updateInteraction(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        subscription: PurchaseSubscription
    ): Promise<InteractionUpdate> {
        const interaction = await this.findInteraction(
            purchase,
            webhook.merchantId
        );
        if (!interaction) return "absent";
        const isSubscriptionOrder =
            subscription.state === "resolved" && subscription.kind !== "none";
        const written = await writeInteractionSubscription(
            this.interactionLogRepository,
            interaction.id,
            { ...purchase, subscription },
            { reopen: isSubscriptionOrder }
        );
        if (written || !isSubscriptionOrder) return "written";
        // Refused: either this answer is already on it, or it was paid as a plain purchase.
        const current = await this.findInteraction(
            purchase,
            webhook.merchantId
        );
        const paidAsPurchase =
            current?.processedAt != null &&
            !(current.payload as PurchasePayload).subscription;
        return paidAsPurchase ? "rewarded" : "written";
    }

    /** A renewal has no checkout of its own: it belongs to whoever already holds the subscription. */
    private async createRenewalInteraction(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        resolved: PurchaseSubscription,
        context: RunContext
    ): Promise<Application> {
        const subscriberGroupId =
            purchase.identityGroupId ??
            (await this.findSubscriberIdentity(
                purchase,
                webhook,
                resolved,
                context
            ));
        if (!subscriberGroupId) {
            log.info(
                { purchaseId: purchase.id },
                "Renewal without a known subscriber, kept pending"
            );
            return "unattributed";
        }
        // A concurrent writer may have attributed the order first: its group is the one that counts.
        const identityGroupId = purchase.identityGroupId
            ? purchase.identityGroupId
            : await this.purchaseRepository.updateIdentityGroup(
                  purchase.id,
                  subscriberGroupId,
                  null
              );
        if (!identityGroupId) return "unattributed";

        const interactionLogId = await this.purchaseInteractionCreator.create({
            purchaseId: purchase.id,
            externalId: purchase.externalId,
            externalCustomerId: purchase.externalCustomerId,
            totalPrice: purchase.totalPrice,
            currencyCode: purchase.currencyCode,
            items: await this.purchaseRepository.findItemsByPurchaseId(
                purchase.id
            ),
            identityGroupId,
            merchantId: webhook.merchantId,
            cancelled:
                purchase.status === "refunded" ||
                purchase.status === "cancelled",
            subscription: resolved,
            createdAt: purchase.createdAt ?? undefined,
            orderedAt: purchase.orderedAt,
        });
        if (interactionLogId) return "applied";
        // A claim created it first, from the order as it read before this answer.
        const update = await this.updateInteraction(
            purchase,
            webhook,
            resolved
        );
        return update === "rewarded" ? "rewarded" : "applied";
    }

    /**
     * Among the customer's linked orders: the group that holds a plan, then the
     * order of the same provider subscription, then the latest.
     */
    private async findSubscriberIdentity(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        resolved: PurchaseSubscription,
        context: RunContext
    ): Promise<string | null> {
        const linked = (
            await this.linkedOrders(
                webhook,
                purchase.externalCustomerId,
                context
            )
        ).filter((order) => order.id !== purchase.id);

        const holders: PurchaseSelect[] = [];
        for (const order of linked) {
            if (
                order.identityGroupId &&
                (await this.holdsPlan(
                    webhook.merchantId,
                    order.identityGroupId,
                    context
                ))
            ) {
                holders.push(order);
            }
        }
        const candidates = holders.length > 0 ? holders : linked;

        const ids = new Set(resolved.providerSubscriptionIds ?? []);
        const sameSubscription = candidates.find((order) =>
            order.subscription?.providerSubscriptionIds?.some((id) =>
                ids.has(id)
            )
        );
        return (sameSubscription ?? candidates[0])?.identityGroupId ?? null;
    }
}
