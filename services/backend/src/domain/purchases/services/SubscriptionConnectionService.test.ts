import { log } from "@backend-infrastructure";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminWalletsRepository } from "../../../infrastructure/keys/AdminWalletsRepository";
import type { MerchantWebhook } from "../db/schema";
import type { SubscriptionResolver, TokenCheck } from "../subscription/types";
import { SubscriptionConnectionService } from "./SubscriptionConnectionService";
import { SubscriptionCredentialsCipher } from "./SubscriptionCredentialsCipher";

vi.mock("@backend-infrastructure", () => ({
    log: { error: vi.fn(), warn: vi.fn() },
}));

const MERCHANT = "merchant-1";

const webhook = (over: Partial<MerchantWebhook> = {}): MerchantWebhook => ({
    id: 1,
    merchantId: MERCHANT,
    hookSignatureKey: "key",
    createdAt: new Date(),
    platform: "shopify",
    subscriptionProvider: null,
    subscriptionCredentials: null,
    ...over,
});

function setup(options: {
    webhook: MerchantWebhook | null;
    check?: TokenCheck;
}) {
    const repository = {
        getWebhookByMerchantId: vi.fn().mockResolvedValue(options.webhook),
        setSubscriptionConnection: vi.fn().mockResolvedValue(undefined),
        setSubscriptionCredentials: vi.fn().mockResolvedValue(undefined),
        resetPendingBackoff: vi.fn().mockResolvedValue(undefined),
        summarisePendingSubscriptions: vi
            .fn()
            .mockResolvedValue({ count: 0, oldestAt: null }),
    };
    const resolver = {
        provider: "recharge",
        verifyToken: vi.fn().mockResolvedValue(options.check ?? "valid"),
        resolveBatch: vi.fn(),
    } satisfies SubscriptionResolver;
    const cipher = new SubscriptionCredentialsCipher(
        new AdminWalletsRepository()
    );
    const service = new SubscriptionConnectionService(
        repository as never,
        cipher,
        { recharge: resolver }
    );
    return { service, repository, resolver };
}

async function connected() {
    const { service, repository, resolver } = setup({ webhook: webhook() });
    await service.connect({
        merchantId: MERCHANT,
        provider: "recharge",
        token: "recharge-token",
    });
    const stored = repository.setSubscriptionConnection.mock.calls[0]?.[1] as {
        provider: "recharge";
        credentials: string;
    };
    return {
        service,
        repository,
        resolver,
        row: webhook({
            subscriptionProvider: "recharge",
            subscriptionCredentials: stored.credentials,
        }),
        stored,
    };
}

describe("SubscriptionConnectionService.connect", () => {
    it("stores the token encrypted once the provider accepts it", async () => {
        const { stored } = await connected();

        expect(stored.provider).toBe("recharge");
        expect(stored.credentials).not.toContain("recharge-token");
    });

    it("asks the merchant to set up the order webhook first", async () => {
        const { service, repository } = setup({ webhook: null });

        await expect(
            service.connect({
                merchantId: MERCHANT,
                provider: "recharge",
                token: "recharge-token",
            })
        ).resolves.toBe("no_webhook");
        expect(repository.setSubscriptionConnection).not.toHaveBeenCalled();
    });

    it("refuses a merchant that is not on Shopify", async () => {
        const { service, repository, resolver } = setup({
            webhook: webhook({ platform: "woocommerce" }),
        });

        await expect(
            service.connect({
                merchantId: MERCHANT,
                provider: "recharge",
                token: "recharge-token",
            })
        ).resolves.toBe("unsupported_platform");
        expect(resolver.verifyToken).not.toHaveBeenCalled();
        expect(repository.setSubscriptionConnection).not.toHaveBeenCalled();
    });

    it("rejects a token no header can carry without calling the provider", async () => {
        const { service, resolver } = setup({ webhook: webhook() });

        await expect(
            service.connect({
                merchantId: MERCHANT,
                provider: "recharge",
                token: "recharge\ntoken",
            })
        ).resolves.toBe("invalid_format");
        expect(resolver.verifyToken).not.toHaveBeenCalled();
    });

    it.each(["unauthorized", "rate_limited", "unavailable"] as const)(
        "stores nothing when the token check is %s",
        async (check) => {
            const { service, repository } = setup({
                webhook: webhook(),
                check,
            });

            await expect(
                service.connect({
                    merchantId: MERCHANT,
                    provider: "recharge",
                    token: "recharge-token",
                })
            ).resolves.toBe(check);
            expect(repository.setSubscriptionConnection).not.toHaveBeenCalled();
        }
    );
});

describe("SubscriptionConnectionService.resolveProvider", () => {
    it("hands back the resolver with the decrypted token", async () => {
        const { service, row } = await connected();

        const provider = await service.resolveProvider(row);

        expect(provider?.token).toBe("recharge-token");
        expect(provider?.resolver.provider).toBe("recharge");
    });

    it("returns null for a merchant without a provider", async () => {
        const { service } = setup({ webhook: webhook() });

        await expect(service.resolveProvider(webhook())).resolves.toBeNull();
    });

    it("reports a stored token that fails its integrity check as unreadable", async () => {
        const { service, row } = await connected();

        await expect(
            service.resolveProvider({ ...row, merchantId: "merchant-2" })
        ).resolves.toBe("unreadable");
    });

    it("reports malformed stored credentials as unreadable", async () => {
        const { service, row } = await connected();

        await expect(
            service.resolveProvider({
                ...row,
                subscriptionCredentials: "not json",
            })
        ).resolves.toBe("unreadable");
    });

    it("lets a key that cannot be loaded surface instead of calling the merchant disconnected", async () => {
        const { service, row } = await connected();
        vi.spyOn(
            AdminWalletsRepository.prototype,
            "deriveKeyBytes"
        ).mockRejectedValueOnce(new Error("kms down"));

        await expect(service.resolveProvider(row)).rejects.toThrow("kms down");
    });
});

describe("SubscriptionConnectionService.recheckAuthError", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    async function rejected() {
        const { service, repository, resolver, row } = await connected();
        await service.recordAuthError(row);
        const credentials = repository.setSubscriptionCredentials.mock
            .calls[0]?.[2] as string;
        repository.setSubscriptionCredentials.mockClear();
        resolver.verifyToken.mockClear();
        return {
            service,
            repository,
            resolver,
            row: { ...row, subscriptionCredentials: credentials },
        };
    }

    it("leaves a recent rejection alone", async () => {
        const { service, resolver, row } = await rejected();

        await expect(service.recheckAuthError(row)).resolves.toBe(false);
        expect(resolver.verifyToken).toHaveBeenCalledTimes(0);
    });

    it("clears the error once the provider accepts the token again", async () => {
        vi.useFakeTimers();
        const { service, repository, row } = await rejected();
        vi.setSystemTime(Date.now() + 16 * 60_000);

        await expect(service.recheckAuthError(row)).resolves.toBe(true);

        expect(repository.setSubscriptionCredentials).toHaveBeenCalledWith(
            MERCHANT,
            row.subscriptionCredentials,
            expect.any(String)
        );
        const cleared = repository.setSubscriptionCredentials.mock
            .calls[0]?.[2] as string;
        expect(
            service.hasAuthError({ ...row, subscriptionCredentials: cleared })
        ).toBe(false);
    });

    it("postpones the next probe when the provider still rejects the token", async () => {
        vi.useFakeTimers();
        const { service, repository, resolver, row } = await rejected();
        resolver.verifyToken.mockResolvedValue("unauthorized");
        vi.setSystemTime(Date.now() + 16 * 60_000);

        await expect(service.recheckAuthError(row)).resolves.toBe(false);

        const refreshed = repository.setSubscriptionCredentials.mock
            .calls[0]?.[2] as string;
        expect(refreshed).not.toBe(row.subscriptionCredentials);
        expect(
            service.hasAuthError({ ...row, subscriptionCredentials: refreshed })
        ).toBe(true);
    });

    it("keeps the error when the provider cannot be reached", async () => {
        vi.useFakeTimers();
        const { service, repository, resolver, row } = await rejected();
        resolver.verifyToken.mockResolvedValue("unavailable");
        vi.setSystemTime(Date.now() + 16 * 60_000);

        await expect(service.recheckAuthError(row)).resolves.toBe(false);
        expect(repository.setSubscriptionCredentials).not.toHaveBeenCalled();
    });

    it("does not probe again within the interval, whatever the last probe answered", async () => {
        vi.useFakeTimers();
        const { service, resolver, row } = await rejected();
        resolver.verifyToken.mockResolvedValue("rate_limited");
        vi.setSystemTime(Date.now() + 16 * 60_000);

        await service.recheckAuthError(row);
        await service.recheckAuthError(row);
        expect(resolver.verifyToken).toHaveBeenCalledTimes(1);

        vi.setSystemTime(Date.now() + 16 * 60_000);
        await service.recheckAuthError(row);
        expect(resolver.verifyToken).toHaveBeenCalledTimes(2);
    });

    it("still throttles the probe when the stored error time cannot be parsed", async () => {
        const { service, resolver, row } = await rejected();
        const stored = JSON.parse(row.subscriptionCredentials ?? "{}");
        const garbled = {
            ...row,
            subscriptionCredentials: JSON.stringify({
                ...stored,
                lastError: { at: "not a date" },
            }),
        };
        resolver.verifyToken.mockResolvedValue("rate_limited");

        await service.recheckAuthError(garbled);
        await service.recheckAuthError(garbled);

        expect(resolver.verifyToken).toHaveBeenCalledTimes(1);
    });

    it("logs unreadable credentials once per interval", async () => {
        vi.useFakeTimers();
        const { service, row } = await rejected();
        const unreadable = { ...row, merchantId: "merchant-2" };
        vi.mocked(log.error).mockClear();

        await service.resolveProvider(unreadable);
        await service.resolveProvider(unreadable);
        expect(log.error).toHaveBeenCalledTimes(1);

        vi.setSystemTime(Date.now() + 16 * 60_000);
        await service.resolveProvider(unreadable);
        expect(log.error).toHaveBeenCalledTimes(2);
    });

    it("has nothing to clear on a connection without an error", async () => {
        const { service, row } = await connected();

        await expect(service.recheckAuthError(row)).resolves.toBe(true);
    });
});

describe("SubscriptionConnectionService status", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("reports the provider and the last authentication error", async () => {
        const { service, repository, row } = await connected();
        await service.recordAuthError(row);
        const credentials = repository.setSubscriptionCredentials.mock
            .calls[0]?.[2] as string;
        repository.getWebhookByMerchantId.mockResolvedValue({
            ...row,
            subscriptionCredentials: credentials,
        });

        const status = await service.getStatus(MERCHANT);

        expect(status.provider).toBe("recharge");
        expect(status.lastError).toMatchObject({ at: expect.any(String) });
    });

    it("reports an error for credentials that cannot be parsed", async () => {
        const { service, repository, row } = await connected();
        const broken = { ...row, subscriptionCredentials: "not json" };
        repository.getWebhookByMerchantId.mockResolvedValue(broken);

        const status = await service.getStatus(MERCHANT);

        expect(status.provider).toBe("recharge");
        expect(status.lastError).toMatchObject({ at: expect.any(String) });
        expect(service.hasAuthError(broken)).toBe(true);
    });

    it("reports the same time on every call for credentials that cannot be parsed", async () => {
        vi.useFakeTimers();
        const { service, row } = await connected();
        const broken = { ...row, subscriptionCredentials: "not json" };

        const first = service.statusOf(broken).lastError;
        vi.setSystemTime(Date.now() + 60_000);
        const second = service.statusOf(broken).lastError;

        expect(second).toEqual(first);
    });

    it("reports an error for a provider whose credentials are missing", async () => {
        const { service } = setup({ webhook: webhook() });

        expect(
            service.statusOf(
                webhook({
                    subscriptionProvider: "recharge",
                    subscriptionCredentials: null,
                })
            ).lastError
        ).not.toBeNull();
    });

    it("says so instead of silently ignoring an error it cannot store", async () => {
        const { service, repository, row } = await connected();
        vi.mocked(log.error).mockClear();

        await service.recordAuthError({
            ...row,
            subscriptionCredentials: "not json",
        });

        expect(repository.setSubscriptionCredentials).not.toHaveBeenCalled();
        expect(log.error).toHaveBeenCalledOnce();
    });

    it("reports nothing for a disconnected merchant", async () => {
        const { service } = setup({ webhook: webhook() });

        await expect(service.getStatus(MERCHANT)).resolves.toEqual({
            provider: null,
            lastError: null,
            disconnectedAt: null,
            graceDays: 7,
            pendingOrders: 0,
            oldestPendingAt: null,
        });
    });

    it("keeps the first error instead of rewriting the row on every failure", async () => {
        const { service, repository, row } = await connected();
        await service.recordAuthError(row);
        const credentials = repository.setSubscriptionCredentials.mock
            .calls[0]?.[2] as string;

        await service.recordAuthError({
            ...row,
            subscriptionCredentials: credentials,
        });

        expect(repository.setSubscriptionCredentials).toHaveBeenCalledOnce();
    });

    it("writes the error only over the credentials it read", async () => {
        const { service, repository, row } = await connected();

        await service.recordAuthError(row);

        expect(repository.setSubscriptionCredentials).toHaveBeenCalledWith(
            MERCHANT,
            row.subscriptionCredentials,
            expect.any(String)
        );
    });

    it("reports a stored authentication error", async () => {
        const { service, repository, row } = await connected();
        await service.recordAuthError(row);
        const credentials = repository.setSubscriptionCredentials.mock
            .calls[0]?.[2] as string;

        expect(service.hasAuthError(row)).toBe(false);
        expect(
            service.hasAuthError({
                ...row,
                subscriptionCredentials: credentials,
            })
        ).toBe(true);
    });

    it("reports the orders waiting on the connection", async () => {
        const { service, repository, row } = await connected();
        repository.getWebhookByMerchantId.mockResolvedValue(row);
        repository.summarisePendingSubscriptions.mockResolvedValue({
            count: 3,
            oldestAt: new Date("2026-11-25T10:00:00Z"),
        });

        await expect(service.getStatus(MERCHANT)).resolves.toMatchObject({
            provider: "recharge",
            pendingOrders: 3,
            oldestPendingAt: "2026-11-25T10:00:00.000Z",
        });
        expect(repository.summarisePendingSubscriptions).toHaveBeenCalledWith(
            row.id
        );
    });
});

describe("SubscriptionConnectionService soft disconnect", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    const NOW = new Date("2026-11-26T12:00:00Z");

    async function disconnected() {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        const { service, repository, row } = await connected();
        repository.getWebhookByMerchantId.mockResolvedValue(row);
        await service.disconnect(MERCHANT);
        const stub = repository.setSubscriptionConnection.mock
            .calls[1]?.[1] as {
            provider: "recharge";
            credentials: string;
        };
        return {
            service,
            repository,
            row: webhook({
                subscriptionProvider: stub.provider,
                subscriptionCredentials: stub.credentials,
            }),
            stub,
        };
    }

    it("keeps the provider and replaces the token with the disconnect time", async () => {
        const { stub } = await disconnected();

        expect(stub.provider).toBe("recharge");
        expect(JSON.parse(stub.credentials)).toEqual({
            v: 1,
            disconnectedAt: NOW.toISOString(),
        });
    });

    it("reports a disconnected merchant without a provider, with the time", async () => {
        const { service, row } = await disconnected();

        expect(service.statusOf(row)).toEqual({
            provider: null,
            lastError: null,
            disconnectedAt: NOW.toISOString(),
        });
        expect(service.hasAuthError(row)).toBe(false);
    });

    it("has no provider to resolve orders with", async () => {
        const { service, row } = await disconnected();

        await expect(service.resolveProvider(row)).resolves.toBeNull();
    });

    it("records no authentication error on a disconnected merchant", async () => {
        const { service, repository, row } = await disconnected();

        await service.recordAuthError(row);

        expect(repository.setSubscriptionCredentials).not.toHaveBeenCalled();
        await expect(service.recheckAuthError(row)).resolves.toBe(false);
    });

    it("keeps the first disconnect time when disconnecting again", async () => {
        const { service, repository, row } = await disconnected();
        repository.getWebhookByMerchantId.mockResolvedValue(row);
        vi.setSystemTime(NOW.getTime() + 60_000);

        await service.disconnect(MERCHANT);

        expect(repository.setSubscriptionConnection).toHaveBeenCalledTimes(2);
    });

    it("has nothing to disconnect without a provider", async () => {
        const { service, repository } = setup({ webhook: webhook() });

        await service.disconnect(MERCHANT);

        expect(repository.setSubscriptionConnection).not.toHaveBeenCalled();
    });

    it("overwrites the stub when the merchant connects again, and wakes the backlog", async () => {
        const { service, repository, row } = await disconnected();
        repository.getWebhookByMerchantId.mockResolvedValue(row);

        await service.connect({
            merchantId: MERCHANT,
            provider: "recharge",
            token: "recharge-token",
        });

        const stored = repository.setSubscriptionConnection.mock
            .calls[2]?.[1] as {
            credentials: string;
        };
        expect(JSON.parse(stored.credentials)).toHaveProperty("token");
        expect(JSON.parse(stored.credentials)).not.toHaveProperty(
            "disconnectedAt"
        );
        expect(repository.resetPendingBackoff).toHaveBeenLastCalledWith(row.id);
    });
});

describe("SubscriptionConnectionService backlog wake-up", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("makes the pending orders due again when a token is connected", async () => {
        const { repository } = await connected();

        expect(repository.resetPendingBackoff).toHaveBeenCalledWith(1);
    });

    it("leaves the backlog alone when the token is refused", async () => {
        const { service, repository } = setup({
            webhook: webhook(),
            check: "unauthorized",
        });

        await service.connect({
            merchantId: MERCHANT,
            provider: "recharge",
            token: "recharge-token",
        });

        expect(repository.resetPendingBackoff).not.toHaveBeenCalled();
    });

    it("makes the pending orders due again when a rejected token works again", async () => {
        vi.useFakeTimers();
        const { service, repository, row } = await connected();
        await service.recordAuthError(row);
        const rejected = {
            ...row,
            subscriptionCredentials: repository.setSubscriptionCredentials.mock
                .calls[0]?.[2] as string,
        };
        repository.resetPendingBackoff.mockClear();
        vi.setSystemTime(Date.now() + 16 * 60_000);

        await expect(service.recheckAuthError(rejected)).resolves.toBe(true);

        expect(repository.resetPendingBackoff).toHaveBeenCalledWith(1);
    });

    it("leaves the backlog alone while the token is still refused", async () => {
        vi.useFakeTimers();
        const { service, repository, resolver, row } = await connected();
        await service.recordAuthError(row);
        const rejected = {
            ...row,
            subscriptionCredentials: repository.setSubscriptionCredentials.mock
                .calls[0]?.[2] as string,
        };
        repository.resetPendingBackoff.mockClear();
        resolver.verifyToken.mockResolvedValue("unauthorized");
        vi.setSystemTime(Date.now() + 16 * 60_000);

        await service.recheckAuthError(rejected);

        expect(repository.resetPendingBackoff).not.toHaveBeenCalled();
    });
});

describe("SubscriptionConnectionService.isTracking", () => {
    const NOW = new Date("2026-11-26T12:00:00Z");
    const stubbed = (ageMs: number) =>
        webhook({
            subscriptionProvider: "recharge",
            subscriptionCredentials: JSON.stringify({
                v: 1,
                disconnectedAt: new Date(NOW.getTime() - ageMs).toISOString(),
            }),
        });
    const { service } = setup({ webhook: null });

    it("tracks a connected merchant, rejected token or not", async () => {
        const { service: connectedService, row } = await connected();

        expect(connectedService.isTracking(row, NOW)).toBe(true);
        expect(
            connectedService.isTracking(
                { ...row, subscriptionCredentials: "not json" },
                NOW
            )
        ).toBe(true);
    });

    it("does not track a merchant without a provider", () => {
        expect(service.isTracking(webhook(), NOW)).toBe(false);
    });

    it("tracks a merchant that disconnected 6 days 23 hours ago", () => {
        expect(
            service.isTracking(
                stubbed(6 * 24 * 3_600_000 + 23 * 3_600_000),
                NOW
            )
        ).toBe(true);
    });

    it("stops tracking a merchant that disconnected 7 days 1 hour ago", () => {
        expect(
            service.isTracking(stubbed(7 * 24 * 3_600_000 + 3_600_000), NOW)
        ).toBe(false);
    });

    it("stops tracking a disconnect time it cannot read", () => {
        expect(
            service.isTracking(
                webhook({
                    subscriptionProvider: "recharge",
                    subscriptionCredentials: JSON.stringify({
                        v: 1,
                        disconnectedAt: "not a date",
                    }),
                }),
                NOW
            )
        ).toBe(false);
    });
});

describe("SubscriptionConnectionService.trackedProvider", () => {
    const NOW = new Date("2026-11-26T12:00:00Z");
    const disconnected = (ageMs: number) =>
        webhook({
            subscriptionProvider: "recharge",
            subscriptionCredentials: JSON.stringify({
                v: 1,
                disconnectedAt: new Date(NOW.getTime() - ageMs).toISOString(),
            }),
        });
    const { service } = setup({ webhook: null });

    it("names the provider of a connected merchant", async () => {
        const { service: connectedService, row } = await connected();

        expect(connectedService.trackedProvider(row, NOW)).toBe("recharge");
    });

    it("names the provider of a merchant that disconnected within 7 days", () => {
        expect(
            service.trackedProvider(disconnected(6 * 24 * 3_600_000), NOW)
        ).toBe("recharge");
    });

    it("names none once the disconnect is 7 days old", () => {
        expect(
            service.trackedProvider(
                disconnected(7 * 24 * 3_600_000 + 3_600_000),
                NOW
            )
        ).toBeNull();
    });

    it("names none for a merchant without a provider", () => {
        expect(service.trackedProvider(webhook(), NOW)).toBeNull();
    });
});

describe("SubscriptionConnectionService.isConnectionUsable", () => {
    it("is usable for a connected token only", async () => {
        const { service, repository, row } = await connected();
        await service.recordAuthError(row);
        const rejected = {
            ...row,
            subscriptionCredentials: repository.setSubscriptionCredentials.mock
                .calls[0]?.[2] as string,
        };

        expect(service.isConnectionUsable(row)).toBe(true);
        expect(service.isConnectionUsable(rejected)).toBe(false);
        expect(service.isConnectionUsable(webhook())).toBe(false);
        expect(
            service.isConnectionUsable({
                ...row,
                subscriptionCredentials: JSON.stringify({
                    v: 1,
                    disconnectedAt: new Date().toISOString(),
                }),
            })
        ).toBe(false);
    });
});
