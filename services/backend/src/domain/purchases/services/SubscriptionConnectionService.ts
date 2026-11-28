import { log } from "@backend-infrastructure";
import type { MerchantWebhook } from "../db/schema";
import type { PurchaseRepository } from "../repositories/PurchaseRepository";
import type { SubscriptionProvider } from "../schemas";
import type {
    SubscriptionConnectionError,
    SubscriptionResolver,
    SubscriptionStatus,
    TokenCheck,
} from "../subscription/types";
import {
    SubscriptionCipherIntegrityError,
    type SubscriptionCredentialsCipher,
} from "./SubscriptionCredentialsCipher";

/** A rejected token is probed again after this long, so a transient 401/403 does not block the merchant for good. */
const AUTH_ERROR_RECHECK_MS = 15 * 60 * 1000;
/** Visible ASCII only: anything else cannot be sent as a header value. */
const TOKEN_PATTERN = /^[\x21-\x7e]+$/;

type StoredCredentials = {
    v: 1;
    token: string;
    lastError: SubscriptionConnectionError | null;
};

type ConnectResult =
    | Exclude<TokenCheck, "valid">
    | "invalid_format"
    | "connected"
    | "no_webhook"
    | "unsupported_platform";

export type ConnectedProvider = {
    resolver: SubscriptionResolver;
    token: string;
};

function parseStored(raw: string | null): StoredCredentials | null {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as Partial<StoredCredentials>;
        return parsed.v === 1 && typeof parsed.token === "string"
            ? {
                  v: 1,
                  token: parsed.token,
                  lastError: parsed.lastError ?? null,
              }
            : null;
    } catch {
        return null;
    }
}

/** Connects a merchant's subscription provider and hands its decrypted token to the resolver job. */
export class SubscriptionConnectionService {
    constructor(
        private readonly purchaseRepository: PurchaseRepository,
        private readonly cipher: SubscriptionCredentialsCipher,
        private readonly resolvers: Record<
            SubscriptionProvider,
            SubscriptionResolver
        >
    ) {}

    /** Per merchant, when a probe or an unreadable-credentials log last ran: each happens once per interval. */
    private readonly lastProbeAt = new Map<string, number>();
    private readonly lastUnreadableLogAt = new Map<string, number>();
    /** Per merchant, when unreadable credentials were first seen by this process: the `at` they report stays put. */
    private readonly unreadableSince = new Map<string, string>();

    async connect(params: {
        merchantId: string;
        provider: SubscriptionProvider;
        token: string;
    }): Promise<ConnectResult> {
        const { merchantId, provider, token } = params;
        const webhook =
            await this.purchaseRepository.getWebhookByMerchantId(merchantId);
        if (!webhook) return "no_webhook";
        if (webhook.platform !== "shopify") return "unsupported_platform";
        if (!TOKEN_PATTERN.test(token)) return "invalid_format";

        const check = await this.resolvers[provider].verifyToken(token);
        if (check !== "valid") return check;

        const credentials = JSON.stringify({
            v: 1,
            token: await this.cipher.encrypt(token, merchantId),
            lastError: null,
        } satisfies StoredCredentials);
        await this.purchaseRepository.setSubscriptionConnection(merchantId, {
            provider,
            credentials,
        });
        return "connected";
    }

    async disconnect(merchantId: string): Promise<void> {
        await this.purchaseRepository.setSubscriptionConnection(
            merchantId,
            null
        );
    }

    async getStatus(merchantId: string): Promise<SubscriptionStatus> {
        return this.statusOf(
            await this.purchaseRepository.getWebhookByMerchantId(merchantId)
        );
    }

    /** A provider whose stored credentials cannot be parsed reports an error too: nothing can be resolved with them. */
    statusOf(webhook: MerchantWebhook | null | undefined): SubscriptionStatus {
        if (!webhook?.subscriptionProvider) {
            return { provider: null, lastError: null };
        }
        const stored = parseStored(webhook.subscriptionCredentials);
        if (stored) {
            this.unreadableSince.delete(webhook.merchantId);
            return {
                provider: webhook.subscriptionProvider,
                lastError: stored.lastError && { at: stored.lastError.at },
            };
        }
        const at =
            this.unreadableSince.get(webhook.merchantId) ??
            new Date().toISOString();
        this.unreadableSince.set(webhook.merchantId, at);
        return {
            provider: webhook.subscriptionProvider,
            lastError: { at },
        };
    }

    /**
     * `null`: no provider connected. `"unreadable"`: the stored credentials fail
     * their integrity check. Any other failure, such as a key that cannot be
     * loaded, is thrown: it says nothing about the credentials.
     */
    async resolveProvider(
        webhook: MerchantWebhook
    ): Promise<ConnectedProvider | "unreadable" | null> {
        if (!webhook.subscriptionProvider) return null;
        const stored = parseStored(webhook.subscriptionCredentials);
        if (!stored) {
            this.logUnreadable(webhook, "Subscription credentials malformed");
            return "unreadable";
        }
        try {
            return {
                resolver: this.resolvers[webhook.subscriptionProvider],
                token: await this.cipher.decrypt(
                    stored.token,
                    webhook.merchantId
                ),
            };
        } catch (err) {
            if (!(err instanceof SubscriptionCipherIntegrityError)) throw err;
            this.logUnreadable(
                webhook,
                "Subscription credentials unreadable",
                err
            );
            return "unreadable";
        }
    }

    /** Whether the stored token was already rejected, or cannot be parsed: the provider is not worth calling. */
    hasAuthError(webhook: MerchantWebhook): boolean {
        return this.statusOf(webhook).lastError !== null;
    }

    /**
     * Kept on the webhook row so the dashboard and the Shopify app card can
     * show it. Credentials that cannot be parsed have no row to write to:
     * `getStatus` reports them on its own.
     */
    async recordAuthError(webhook: MerchantWebhook): Promise<void> {
        const raw = webhook.subscriptionCredentials;
        const stored = parseStored(raw);
        if (!(raw && stored)) {
            this.logUnreadable(webhook, "Subscription credentials malformed");
            return;
        }
        if (stored.lastError) return;
        await this.writeLastError(webhook, raw, stored);
    }

    /**
     * Probes a rejected token once its error is old enough and clears the error
     * when the provider accepts it again.
     * @returns Whether the connection is usable.
     */
    async recheckAuthError(webhook: MerchantWebhook): Promise<boolean> {
        const raw = webhook.subscriptionCredentials;
        const stored = parseStored(raw);
        if (!(raw && stored)) {
            this.logUnreadable(webhook, "Subscription credentials malformed");
            return false;
        }
        if (!stored.lastError) return true;
        if (!this.probeDue(webhook.merchantId, stored.lastError.at)) {
            return false;
        }

        const connected = await this.resolveProvider(webhook);
        if (!connected || connected === "unreadable") return false;
        const check = await connected.resolver.verifyToken(connected.token);
        if (check === "valid") {
            await this.purchaseRepository.setSubscriptionCredentials(
                webhook.merchantId,
                raw,
                JSON.stringify({
                    ...stored,
                    lastError: null,
                } satisfies StoredCredentials)
            );
            return true;
        }
        if (check === "unauthorized") {
            await this.writeLastError(webhook, raw, stored);
        }
        return false;
    }

    /** Claims the next probe slot: one probe per interval, whatever the outcome. */
    private probeDue(merchantId: string, errorAt: string): boolean {
        const now = Date.now();
        const errorTime = Date.parse(errorAt);
        const last = Math.max(
            Number.isFinite(errorTime) ? errorTime : 0,
            this.lastProbeAt.get(merchantId) ?? 0
        );
        if (now - last < AUTH_ERROR_RECHECK_MS) return false;
        this.lastProbeAt.set(merchantId, now);
        return true;
    }

    private logUnreadable(
        webhook: MerchantWebhook,
        message: string,
        err?: unknown
    ): void {
        const now = Date.now();
        const last = this.lastUnreadableLogAt.get(webhook.merchantId) ?? 0;
        if (now - last < AUTH_ERROR_RECHECK_MS) return;
        this.lastUnreadableLogAt.set(webhook.merchantId, now);
        log.error({ err, merchantId: webhook.merchantId }, message);
    }

    private async writeLastError(
        webhook: MerchantWebhook,
        raw: string,
        stored: StoredCredentials
    ): Promise<void> {
        await this.purchaseRepository.setSubscriptionCredentials(
            webhook.merchantId,
            raw,
            JSON.stringify({
                ...stored,
                lastError: { at: new Date().toISOString() },
            } satisfies StoredCredentials)
        );
    }
}
