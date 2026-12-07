import { log, productEvents } from "@backend-infrastructure";
import type {
    ConnectedProvider,
    MerchantWebhook,
    PurchaseRepository,
    PurchaseSelect,
    PurchaseSubscription,
    ResolvedSubscriptionOrder,
    SubscriptionConnectionService,
} from "../domain/purchases";
import {
    AUTH_ERROR_RECHECK_MS,
    OUTAGE_GRACE_MS,
    SubscriptionAuthError,
    SubscriptionRateLimitError,
    SubscriptionUnavailableError,
} from "../domain/purchases";
import type { AssetLogRepository } from "../domain/rewards/repositories/AssetLogRepository";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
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
 */
type ResolutionOutcome =
    | "resolved"
    | "retry"
    | "unresolved"
    | "skipped"
    | "throttled";

type ResolutionBatchResult = Record<ResolutionOutcome, number> & {
    dropped: number;
};

/** What stops the rest of a webhook's orders from being sent to the provider in this run. */
type BlockingAnswer = "down" | "unavailable";
type WebhookBlock = "throttled" | BlockingAnswer;

type Connection = ConnectedProvider | "auth_error" | "unavailable" | null;

/** `window` is the order's age at which it is given up; `delayMs` overrides the backoff. */
type RetryPolicy = {
    window: number;
    spendAttempt: boolean;
    delayMs?: number;
};

/** The provider is working and does not know the order yet. */
const PROVIDER_UNKNOWN: RetryPolicy = {
    window: GIVE_UP_AFTER_MS,
    spendAttempt: true,
};
/** Something other than the provider's answer kept the order from being classified. */
const OUTAGE_BACKOFF: RetryPolicy = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: true,
};
/** The token is rejected or gone: no attempt is spent, and the order is not rewritten every minute. */
const PROVIDER_DOWN: RetryPolicy = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: false,
    delayMs: AUTH_ERROR_RECHECK_MS,
};
/** The provider or the connection check failed for now: a short blip must not delay healthy orders by minutes. */
const PROVIDER_UNAVAILABLE: RetryPolicy = {
    window: OUTAGE_GRACE_MS,
    spendAttempt: false,
    delayMs: BACKOFF_BASE_MS,
};

/** What `ask` could not classify an order for, and the policy to retry it under. */
const RETRY_POLICIES = {
    retry: PROVIDER_UNKNOWN,
    failed: OUTAGE_BACKOFF,
    down: PROVIDER_DOWN,
    unavailable: PROVIDER_UNAVAILABLE,
} as const satisfies Record<string, RetryPolicy>;

/** What `apply` did: `waiting` means the order has no interaction yet, so a claim may still create one. */
type Application = "applied" | "waiting" | "unattributed";

/** Per-run state: webhook blocks and memoised lookups shared by the batch's orders. */
type RunContext = {
    now: Date;
    webhooks: Map<number, MerchantWebhook>;
    remaining: Map<number, PurchaseSelect[]>;
    blocked: Map<number, WebhookBlock>;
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
    pending: PurchaseSubscription | null
): PurchaseSubscription {
    return {
        state: "unresolved",
        attempts: pending?.attempts ?? 0,
        nextAttemptAt: null,
        ...(pending?.candidate ? { candidate: pending.candidate } : {}),
    };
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
        const deadline = Date.now() + RUN_BUDGET_MS;
        const result: ResolutionBatchResult = {
            resolved: 0,
            retry: 0,
            unresolved: 0,
            skipped: 0,
            throttled: 0,
            dropped: await this.dropUnclaimed(now),
        };
        const due =
            await this.purchaseRepository.findDueSubscriptionResolutions(
                now,
                options.limit,
                Math.max(1, Math.ceil(options.limit / 2)),
                { above: BACKLOG_THRESHOLD, perWebhook: BACKLOG_PER_WEBHOOK }
            );
        if (due.length === 0) return result;

        const context: RunContext = {
            now,
            webhooks: new Map(
                (
                    await this.purchaseRepository.findWebhooksByIds([
                        ...new Set(due.map((purchase) => purchase.webhookId)),
                    ])
                ).map((webhook) => [webhook.id, webhook])
            ),
            remaining: groupByWebhook(due),
            blocked: new Map(),
            connections: new Map(),
            linked: new Map(),
            plans: new Map(),
        };
        for (const purchase of due) {
            if (Date.now() >= deadline) break;
            context.remaining.get(purchase.webhookId)?.shift();
            result[await this.processOne(purchase, context)]++;
        }
        return result;
    }

    /** A merchant whose connection is down keeps its unclaimed orders for the grace window, so a late claim can still reach them. */
    private async dropUnclaimed(now: Date): Promise<number> {
        const cutoff = new Date(now.getTime() - GIVE_UP_AFTER_MS);
        const staleIds =
            await this.purchaseRepository.findWebhookIdsWithUnclaimedSubscriptions(
                cutoff
            );
        const down = (
            staleIds.length > 0
                ? await this.purchaseRepository.findWebhooksByIds(staleIds)
                : []
        )
            .filter(
                (webhook) => !this.connectionService.isConnectionUsable(webhook)
            )
            .map((webhook) => webhook.id);
        const dropped =
            await this.purchaseRepository.dropUnclaimedSubscriptions(cutoff, {
                except: down,
            });
        if (down.length === 0) return dropped;
        return (
            dropped +
            (await this.purchaseRepository.dropUnclaimedSubscriptions(
                new Date(now.getTime() - OUTAGE_GRACE_MS),
                { only: down }
            ))
        );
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
                    context.now,
                    policy
                );
            }
            return await this.resolveOne(purchase, webhook, context);
        } catch (err) {
            log.error(
                { err, purchaseId: purchase.id },
                "Subscription resolution failed"
            );
            return this.recover(purchase, webhook, context.now);
        }
    }

    /** A failing order must still age toward the give-up, or it would sit at the head of the queue forever. */
    private async recover(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook | undefined,
        now: Date
    ): Promise<ResolutionOutcome> {
        try {
            if (!(webhook && purchase.subscription)) {
                await this.markUnresolved(purchase, purchase.subscription);
                return "unresolved";
            }
            return await this.retryOrGiveUp(
                purchase,
                webhook,
                purchase.subscription,
                now,
                OUTAGE_BACKOFF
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
            await this.markUnresolved(purchase, pending);
            return "unresolved";
        }

        if (!(await this.canEarn(purchase, webhook, context))) {
            const outcome = await this.retryOrGiveUp(
                purchase,
                webhook,
                pending,
                context.now,
                OUTAGE_BACKOFF
            );
            return outcome === "retry" ? "skipped" : outcome;
        }

        const answer = await this.ask(purchase, webhook, context);
        if (answer === "throttled") return "throttled";
        if (typeof answer === "string") {
            return this.retryOrGiveUp(
                purchase,
                webhook,
                pending,
                context.now,
                RETRY_POLICIES[answer]
            );
        }

        const resolved: PurchaseSubscription = {
            state: "resolved",
            attempts: pending.attempts,
            nextAttemptAt: null,
            kind: answer.kind,
            providerSubscriptionIds: answer.providerSubscriptionIds,
            chargeIds: answer.chargeIds,
            cyclesCovered: answer.cyclesCovered,
            merchandiseAmount: answer.merchandiseAmount,
        };
        // The reward is written before the order leaves the queue; apply is idempotent.
        const application = await this.apply(
            purchase,
            webhook,
            resolved,
            context
        );
        if (application === "unattributed") {
            // Only a renewal is unattributed. The provider confirmed it, so giving up must withhold the reward, not pay a purchase.
            return this.retryOrGiveUp(
                purchase,
                webhook,
                { ...pending, candidate: "possible_renewal" },
                context.now,
                OUTAGE_BACKOFF
            );
        }
        await this.purchaseRepository.updateSubscription(purchase.id, resolved);
        if (resolved.kind !== "none") {
            this.forgetCustomer(purchase, webhook, context);
        }
        if (application === "waiting") {
            // A claim may have created the interaction while the order still read pending.
            await this.updateInteraction(purchase, webhook, resolved);
        }
        productEvents.track("subscription_order_resolved", null, {
            kind: answer.kind,
            provider: webhook.subscriptionProvider ?? "unknown",
        });
        return "resolved";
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
    ): Promise<
        ResolvedSubscriptionOrder | keyof typeof RETRY_POLICIES | "throttled"
    > {
        const connected = await this.connection(webhook, context);
        if (!connected || connected === "auth_error") {
            return this.blockWebhook(webhook, "down", context);
        }
        if (connected === "unavailable") {
            return this.blockWebhook(webhook, "unavailable", context);
        }
        try {
            return await connected.resolver.resolve(
                {
                    externalId: purchase.externalId,
                    currencyCode: purchase.currencyCode,
                    isChargeCounted: (chargeId) =>
                        this.purchaseRepository.hasCountedCharge({
                            webhookId: webhook.id,
                            chargeId,
                            excludePurchaseId: purchase.id,
                        }),
                },
                connected.token
            );
        } catch (err) {
            return this.handleResolverError(err, purchase, webhook, context);
        }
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
            const answer = await this.blockWebhook(webhook, "down", context);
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

    /** Pushes the throttled order and the webhook's other batch orders back, without counting an attempt. */
    private async deferThrottled(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        retryAfterMs: number,
        context: RunContext
    ): Promise<void> {
        const delayMs = Math.min(
            Math.max(retryAfterMs, BACKOFF_BASE_MS),
            BACKOFF_CAP_MS
        );
        const others = context.remaining.get(purchase.webhookId) ?? [];
        context.remaining.set(purchase.webhookId, []);
        for (const order of [purchase, ...others]) {
            if (!order.subscription) continue;
            await this.retryOrGiveUp(
                order,
                webhook,
                order.subscription,
                context.now,
                { ...PROVIDER_DOWN, delayMs }
            );
        }
    }

    /** Orders that cannot be answered age toward the give-up, with or without a provider call. */
    private async retryOrGiveUp(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription,
        now: Date,
        retry: RetryPolicy
    ): Promise<"retry" | "unresolved"> {
        const attempts = pending.attempts + (retry.spendAttempt ? 1 : 0);
        if (isPastWindow(purchase, now, retry)) {
            await this.giveUp(purchase, webhook, { ...pending, attempts });
            return "unresolved";
        }
        await this.purchaseRepository.updateSubscription(purchase.id, {
            ...pending,
            attempts,
            nextAttemptAt: new Date(
                now.getTime() + (retry.delayMs ?? backoffMs(attempts))
            ).toISOString(),
        });
        return "retry";
    }

    private async markUnresolved(
        purchase: PurchaseSelect,
        pending: PurchaseSubscription | null
    ): Promise<void> {
        await this.purchaseRepository.updateSubscription(
            purchase.id,
            unresolvedFrom(pending)
        );
    }

    /** The interaction is settled before the order leaves the queue, and again if a claim created it meanwhile. */
    private async giveUp(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        pending: PurchaseSubscription
    ): Promise<void> {
        const unresolved = unresolvedFrom(pending);
        const hadInteraction = await this.updateInteraction(
            purchase,
            webhook,
            unresolved
        );
        await this.purchaseRepository.updateSubscription(
            purchase.id,
            unresolved
        );
        if (!hadInteraction) {
            await this.updateInteraction(purchase, webhook, unresolved);
        }
    }

    private async apply(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        resolved: PurchaseSubscription,
        context: RunContext
    ): Promise<Application> {
        const hadInteraction = await this.updateInteraction(
            purchase,
            webhook,
            resolved
        );
        if (resolved.kind === "renewal" && !hadInteraction) {
            return this.createRenewalInteraction(
                purchase,
                webhook,
                resolved,
                context
            );
        }
        return hadInteraction ? "applied" : "waiting";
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

    /** True when the order already had an interaction waiting on this answer. */
    private async updateInteraction(
        purchase: PurchaseSelect,
        webhook: MerchantWebhook,
        subscription: PurchaseSubscription
    ): Promise<boolean> {
        const interaction = await this.findInteraction(
            purchase,
            webhook.merchantId
        );
        if (!interaction) return false;
        await writeInteractionSubscription(
            this.interactionLogRepository,
            interaction.id,
            subscription
        );
        return true;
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
        });
        if (!interactionLogId) {
            // A claim created it first, from the order as it read before this answer.
            await this.updateInteraction(purchase, webhook, resolved);
        }
        return "applied";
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
