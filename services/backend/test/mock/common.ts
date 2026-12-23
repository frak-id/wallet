import { t as backendT } from "@backend-utils";
import { Elysia, status, t } from "elysia";
import type { Address, LocalAccount } from "viem";
import { vi } from "vitest";
// Import the real broadcast schema rather than redefining it in the mock, so
// the mocked notifications module stays in sync with the production DTO.
import { PushBroadcastSchema } from "../../src/domain/notifications/dto/PushBroadcastDto";
import { viemMocks } from "./viem";

/* -------------------------------------------------------------------------- */
/*                            Infrastructure Mocks                            */
/* -------------------------------------------------------------------------- */

export const pricingRepositoryMocks = {
    getTokenPrice: vi.fn(() =>
        Promise.resolve({ eur: 1.2, usd: 1.0, gbp: 0.8 })
    ),
};

export const adminWalletsRepositoryMocks = {
    getKeySpecificAccount: vi.fn(() =>
        Promise.resolve(undefined as undefined | LocalAccount)
    ),
    getProductSpecificAccount: vi.fn(() =>
        Promise.resolve(undefined as undefined | LocalAccount)
    ),
    getMutexForAccount: vi.fn(() => ({
        runExclusive: vi.fn((fn: () => Promise<unknown>) => fn()),
    })),
};

export const rateLimitStoreMocks = {
    consume: vi.fn(() => true),
    getRemaining: vi.fn(() => 1),
    getResetAt: vi.fn(() => Date.now()),
    retryAfterSec: vi.fn(() => 1),
};

export const rolesRepositoryMocks = {
    getRoles: vi.fn(() => Promise.resolve([])),
};

export const JwtContextMock = {
    wallet: {
        sign: vi.fn(() => Promise.resolve("mock-jwt-token")),
        verify: vi.fn(() => Promise.resolve({ wallet: "0x123" })),
    },
    walletSdk: {
        sign: vi.fn(() => Promise.resolve("mock-sdk-jwt-token")),
        verify: vi.fn(() => Promise.resolve({ wallet: "0x123" })),
    },
    business: {
        sign: vi.fn(() => Promise.resolve("mock-business-jwt-token")),
        verify: vi.fn(() => Promise.resolve({ wallet: "0x123" })),
    },
    anonymousMerge: {
        sign: vi.fn(() => Promise.resolve("mock-anonymous-merge-token")),
        verify: vi.fn(() => Promise.resolve(null)),
    },
    installTicket: {
        sign: vi.fn(() => Promise.resolve("mock-install-ticket")),
        verify: vi.fn(() => Promise.resolve(null)),
    },
    businessInvitation: {
        sign: vi.fn(() => Promise.resolve("mock-business-invitation-token")),
        verify: vi.fn(() => Promise.resolve(null)),
    },
};

/**
 * Flexible database mock for Drizzle ORM.
 * Use __setSelectResponse, __setInsertResponse, etc. to configure responses.
 * Use __reset() to clear all configurations.
 */
const mockFunctions = {
    selectMockFn: () => Promise.resolve([]),
    insertMockFn: () => Promise.resolve([]),
    updateMockFn: () => Promise.resolve([]),
    deleteMockFn: () => Promise.resolve([]),
    findManyMockFn: () => Promise.resolve([]),
    // Raw `db.execute`: returns rows verbatim, so tests assert mapping only.
    executeMockFn: () => Promise.resolve([]),
};

const deleteExecuteMock = vi.fn(() => mockFunctions.deleteMockFn());
// biome-ignore lint/suspicious/noExplicitAny: Mock typing
const transactionMock = vi.fn(async (fn: any) => fn(dbMock));
// biome-ignore lint/suspicious/noExplicitAny: Mock typing
const updateMock = vi.fn((_table?: any) => ({
    set: vi.fn(() => ({
        where: vi.fn(() => ({
            returning: vi.fn(() => mockFunctions.updateMockFn()),
            // biome-ignore lint/suspicious/noThenProperty: Promise-like mock
            then: (onfulfilled?: (value: unknown) => unknown) =>
                mockFunctions.updateMockFn().then(onfulfilled),
        })),
    })),
}));

const createThenable = (
    promiseFn: () => Promise<unknown>,
    chainMethods: Record<string, unknown> = {}
) => ({
    // biome-ignore lint/suspicious/noThenProperty: Promise-like mock
    then: (
        onfulfilled?: (value: unknown) => unknown,
        onrejected?: (reason: unknown) => unknown
    ) => promiseFn().then(onfulfilled, onrejected),
    catch: (onrejected?: (reason: unknown) => unknown) =>
        promiseFn().catch(onrejected),
    finally: (onfinally?: () => void) => promiseFn().finally(onfinally),
    ...chainMethods,
});

export const dbMock = {
    select: vi.fn(() => ({
        from: vi.fn(() => ({
            where: vi.fn((_condition?: unknown) => {
                const chainable = {
                    limit: vi.fn((_count?: number) =>
                        mockFunctions.selectMockFn()
                    ),
                    execute: vi.fn(() => mockFunctions.selectMockFn()),
                    innerJoin: vi.fn(() => ({
                        where: vi.fn(() => ({
                            limit: vi.fn(() => mockFunctions.selectMockFn()),
                        })),
                    })),
                };
                return createThenable(
                    () => mockFunctions.selectMockFn(),
                    chainable
                );
            }),
            innerJoin: vi.fn(() => ({
                where: vi.fn(() => ({
                    limit: vi.fn(() => mockFunctions.selectMockFn()),
                })),
            })),
            limit: vi.fn(() => mockFunctions.selectMockFn()),
        })),
    })),
    insert: vi.fn(() => ({
        values: vi.fn(() => ({
            returning: vi.fn(() => mockFunctions.insertMockFn()),
            onConflictDoUpdate: vi.fn(() => ({
                returning: vi.fn(() => mockFunctions.insertMockFn()),
            })),
            onConflictDoNothing: vi.fn(() => ({
                returning: vi.fn(() => mockFunctions.insertMockFn()),
            })),
        })),
    })),
    update: updateMock,
    delete: vi.fn(() => ({
        where: vi.fn(() => {
            // Make it callable directly (returns promise) or with .execute()
            const deleteResult = () => mockFunctions.deleteMockFn();
            return Object.assign(deleteResult, {
                execute: deleteExecuteMock,
                // biome-ignore lint/suspicious/noThenProperty: mocked stuff
                then: (onfulfilled?: (value: unknown) => unknown) => {
                    deleteExecuteMock();
                    const promise = mockFunctions.deleteMockFn();
                    return promise.then(onfulfilled);
                },
            });
        }),
    })),
    transaction: transactionMock,
    execute: vi.fn((_query?: unknown) => mockFunctions.executeMockFn()),
    query: {
        purchaseStatusTable: {
            findMany: vi.fn((_opts?: unknown) =>
                mockFunctions.findManyMockFn()
            ),
        },
        pushTokensTable: {
            findMany: vi.fn((_opts?: unknown) =>
                mockFunctions.findManyMockFn()
            ),
            findFirst: vi.fn((_opts?: unknown) => {
                // findFirst returns a single item or undefined
                const result = mockFunctions.selectMockFn();
                return result.then((items: unknown[]) =>
                    items.length > 0 ? items[0] : undefined
                );
            }),
        },
        pairingTable: {
            findMany: vi.fn((_opts?: unknown) =>
                mockFunctions.findManyMockFn()
            ),
            findFirst: vi.fn((_opts?: unknown) => {
                // findFirst returns a single item or undefined
                const result = mockFunctions.selectMockFn();
                return result.then((items: unknown[]) =>
                    items.length > 0 ? items[0] : undefined
                );
            }),
        },
    },
    // biome-ignore lint/suspicious/noExplicitAny: Mock configuration
    __setSelectResponse: (fn: any) => {
        mockFunctions.selectMockFn = fn;
    },
    // biome-ignore lint/suspicious/noExplicitAny: Mock configuration
    __setInsertResponse: (fn: any) => {
        mockFunctions.insertMockFn = fn;
    },
    // biome-ignore lint/suspicious/noExplicitAny: Mock configuration
    __setUpdateResponse: (fn: any) => {
        mockFunctions.updateMockFn = fn;
    },
    // biome-ignore lint/suspicious/noExplicitAny: Mock configuration
    __setDeleteResponse: (fn: any) => {
        mockFunctions.deleteMockFn = fn;
    },
    // biome-ignore lint/suspicious/noExplicitAny: Mock configuration
    __setFindManyResponse: (fn: any) => {
        mockFunctions.findManyMockFn = fn;
    },
    // biome-ignore lint/suspicious/noExplicitAny: Mock configuration
    __setExecuteResponse: (fn: any) => {
        mockFunctions.executeMockFn = fn;
    },
    __getDeleteExecuteMock: () => deleteExecuteMock,
    __getTransactionMock: () => transactionMock,
    __getUpdateMock: () => updateMock,
    __reset: () => {
        mockFunctions.selectMockFn = () => Promise.resolve([]);
        mockFunctions.insertMockFn = () => Promise.resolve([]);
        mockFunctions.updateMockFn = () => Promise.resolve([]);
        mockFunctions.deleteMockFn = () => Promise.resolve([]);
        mockFunctions.findManyMockFn = () => Promise.resolve([]);
        mockFunctions.executeMockFn = () => Promise.resolve([]);
        deleteExecuteMock.mockClear();
        transactionMock.mockClear();
        updateMock.mockClear();
    },
};

class UnauthorizedError extends Error {
    constructor(message = "Unauthorized") {
        super(message);
        this.name = "UnauthorizedError";
    }
}

export const sessionContextMock = new Elysia({ name: "Macro.session" })
    .guard({
        headers: t.Object({
            "x-wallet-auth": t.Optional(t.String()),
            "x-wallet-sdk-auth": t.Optional(t.String()),
        }),
    })
    .error({ UNAUTHORIZED: UnauthorizedError })
    .onError({ as: "global" }, ({ code, set }) => {
        if (code === "UNAUTHORIZED") {
            set.status = 401;
            return "Unauthorized";
        }
    })
    .macro({
        withWalletAuthent: {
            async resolve({ headers }) {
                const walletAuth = headers["x-wallet-auth"];
                if (!walletAuth) {
                    throw new UnauthorizedError();
                }
                // biome-ignore lint/suspicious/noExplicitAny: Mock function accepts arguments at runtime
                const auth = await (JwtContextMock.wallet.verify as any)(
                    walletAuth
                );
                if (!auth) {
                    throw new UnauthorizedError();
                }
                // Return the auth
                return { walletSession: auth };
            },
        },
        withWalletOrSdkAuthent: {
            async resolve({ headers }) {
                const walletAuth = headers["x-wallet-auth"];
                if (walletAuth) {
                    const walletAuthSession = await (
                        JwtContextMock.wallet.verify as (
                            token: string
                        ) => Promise<unknown>
                    )(walletAuth);
                    if (walletAuthSession) {
                        return { walletSession: walletAuthSession };
                    }
                }

                const walletSdkAuth = headers["x-wallet-sdk-auth"];
                if (walletSdkAuth) {
                    const walletSdkAuthSession = await (
                        JwtContextMock.walletSdk.verify as (
                            token: string
                        ) => Promise<unknown>
                    )(walletSdkAuth);
                    if (walletSdkAuthSession) {
                        return { walletSession: walletSdkAuthSession };
                    }
                }

                throw new UnauthorizedError();
            },
        },
        withOptionalWalletOrSdkAuthent: {
            async resolve({ headers }) {
                const walletAuth = headers["x-wallet-auth"];
                if (walletAuth) {
                    const walletAuthSession = await (
                        JwtContextMock.wallet.verify as (
                            token: string
                        ) => Promise<unknown>
                    )(walletAuth);
                    if (walletAuthSession) {
                        return { walletSession: walletAuthSession };
                    }
                }

                const walletSdkAuth = headers["x-wallet-sdk-auth"];
                if (walletSdkAuth) {
                    const walletSdkAuthSession = await (
                        JwtContextMock.walletSdk.verify as (
                            token: string
                        ) => Promise<unknown>
                    )(walletSdkAuth);
                    if (walletSdkAuthSession) {
                        return { walletSession: walletSdkAuthSession };
                    }
                }

                return { walletSession: undefined };
            },
        },
        withWalletSdkAuthent: {
            async resolve({ headers }) {
                const walletSdkAuth = headers["x-wallet-sdk-auth"];
                if (!walletSdkAuth) {
                    throw new UnauthorizedError();
                }
                // biome-ignore lint/suspicious/noExplicitAny: Mock function accepts arguments at runtime
                const auth = await (JwtContextMock.walletSdk.verify as any)(
                    walletSdkAuth
                );
                if (!auth) {
                    throw new UnauthorizedError();
                }
                // Return the auth
                return { walletSdkSession: auth };
            },
        },
    });

/* -------------------------------------------------------------------------- */
/*                      Business Session Middleware Mock                      */
/* -------------------------------------------------------------------------- */

const SAFE_METHODS = new Set(["GET", "HEAD"]);

type MockMerchantPermissions = {
    read: boolean;
    write: boolean;
    readSecrets: boolean;
    source: "owner" | "admin" | "shopify" | "platform-admin" | "none";
};

const NO_MOCK_PERMISSIONS: MockMerchantPermissions = {
    read: false,
    write: false,
    readSecrets: false,
    source: "none",
};

// Controllable access toggles, reset by each test's beforeEach. Access
// granted + genuine denied mirrors the platform-admin bypass (read-only).
let mockMerchantAccessGranted = true;
export function setMockMerchantAccess(granted: boolean) {
    mockMerchantAccessGranted = granted;
}
let mockGenuineMerchantAccessGranted = true;
export function setMockGenuineMerchantAccess(granted: boolean) {
    mockGenuineMerchantAccessGranted = granted;
}
let mockPlatformAdmin = false;
export function setMockPlatformAdmin(granted: boolean) {
    mockPlatformAdmin = granted;
}
let mockStepUpFresh = true;
export function setMockStepUpFresh(fresh: boolean) {
    mockStepUpFresh = fresh;
}

function mockPermissions(): MockMerchantPermissions {
    if (!mockMerchantAccessGranted) {
        return NO_MOCK_PERMISSIONS;
    }
    if (mockGenuineMerchantAccessGranted) {
        return { read: true, write: true, readSecrets: true, source: "admin" };
    }
    return {
        read: true,
        write: false,
        readSecrets: false,
        source: "platform-admin",
    };
}

export const businessSessionContextMock = new Elysia({
    name: "Context.businessSession",
})
    .guard({
        headers: t.Object({
            "x-business-auth": t.Optional(t.String()),
            "x-shopify-session-token": t.Optional(t.String()),
        }),
    })
    .resolve(async ({ headers }) => {
        const businessAuth = headers["x-business-auth"];
        if (!businessAuth) {
            return {
                businessSession: null,
                shopifySession: null,
                getMerchantPermissions: (_merchantId: string) =>
                    Promise.resolve(NO_MOCK_PERMISSIONS),
            };
        }

        // biome-ignore lint/suspicious/noExplicitAny: Mock function accepts arguments at runtime
        const session = await (JwtContextMock.business.verify as any)(
            businessAuth
        );
        return {
            businessSession: session || null,
            shopifySession: null,
            getMerchantPermissions: (_merchantId: string) =>
                Promise.resolve(mockPermissions()),
        };
    })
    .macro({
        businessAuthenticated(_skip?: boolean) {
            return {
                // biome-ignore lint/suspicious/noExplicitAny: Mock function needs flexible typing
                beforeHandle: async ({ headers, set }: any) => {
                    const businessAuth = headers["x-business-auth"];
                    const session =
                        await // biome-ignore lint/suspicious/noExplicitAny: Mock function accepts arguments at runtime
                        (JwtContextMock.business.verify as any)(businessAuth);

                    if (!session) {
                        set.status = 401;
                        return "Unauthorized - Invalid business token";
                    }
                },
            };
        },
        // Mirrors the real macro: same status codes/bodies, method→capability
        // mapping, and `merchantPermissions` injection.
        requireMerchantAccess(enabled?: boolean) {
            if (!enabled) return;
            return {
                resolve: async ({
                    params,
                    request,
                    businessSession,
                    shopifySession,
                    getMerchantPermissions,
                    // biome-ignore lint/suspicious/noExplicitAny: Mock needs flexible typing
                }: any) => {
                    if (!businessSession && !shopifySession) {
                        return status(401, "Authentication required");
                    }
                    const merchantPermissions = await getMerchantPermissions?.(
                        params?.merchantId
                    );
                    const hasAccess = SAFE_METHODS.has(request.method)
                        ? merchantPermissions?.read
                        : merchantPermissions?.write;
                    if (!hasAccess) {
                        return status(403, "Access denied");
                    }
                    return { merchantPermissions };
                },
            };
        },
        // Same status codes as the real macros; `setMockPlatformAdmin` and
        // `setMockStepUpFresh` stand in for the allow-list and the 2FA window.
        platformAdminAuthenticated(enabled?: boolean) {
            if (!enabled) return;
            return {
                // biome-ignore lint/suspicious/noExplicitAny: Mock needs flexible typing
                beforeHandle: ({ businessSession }: any) => {
                    if (!businessSession) return status(401, "Unauthorized");
                    if (!mockPlatformAdmin) {
                        return status(403, "Platform admin access required");
                    }
                },
            };
        },
        requireStepUp(enabled?: boolean) {
            if (!enabled) return;
            return {
                // biome-ignore lint/suspicious/noExplicitAny: Mock needs flexible typing
                beforeHandle: ({ businessSession }: any) => {
                    if (!businessSession) return status(401, "Unauthorized");
                    if (!mockStepUpFresh) {
                        return status(401, "step-up-required");
                    }
                },
            };
        },
    })
    .as("scoped");

vi.mock("../../src/api/business/middleware/session", () => ({
    businessSessionContext: businessSessionContextMock,
    StepUpRequired401: backendT.Union([
        backendT.String(),
        backendT.ErrorResponse,
    ]),
}));

vi.mock("@backend-infrastructure", () => ({
    pricingRepository: pricingRepositoryMocks,
    viemClient: viemMocks,
    adminWalletsRepository: adminWalletsRepositoryMocks,
    rolesRepository: rolesRepositoryMocks,
    getBannedAuthenticatorIds: async () => new Set<string>(),
    sessionContext: sessionContextMock,
    rateLimitMiddleware: () => new Elysia({ name: "Mock.rateLimit" }),
    createRateLimitStore: () => rateLimitStoreMocks,
    // Real session-mint call sites (login/shopify/invite claim) resolve the
    // client IP off the raw request — a trivial pass-through is enough here,
    // no test asserts on the extracted IP itself.
    getClientIp: () => undefined,
    ipRateLimitKey: (ip: string) => `ip:${ip}`,
    clientIpRateLimitKey: () => null,
    get JwtContext() {
        return JwtContextMock;
    },
    get db() {
        return dbMock;
    },
    log: {
        debug: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
    },
    eventEmitter: {
        emit: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
    },
    productEvents: { track: vi.fn() },
    businessMetrics: {
        settlementRewards: vi.fn(),
        settlementTx: vi.fn(),
        settlementErrors: vi.fn(),
        settlementRequeued: vi.fn(),
        rewardInteractions: vi.fn(),
        frakWelcomeBonuses: vi.fn(),
        webhookError: vi.fn(),
        notificationsSent: vi.fn(),
        loginChallenge: vi.fn(),
        affiliateWatermarkLagSeconds: vi.fn(),
    },
    infraMetrics: {
        advisoryLockAcquired: vi.fn(),
        advisoryLockContended: vi.fn(),
        advisoryLockHoldTimer: vi.fn(() => vi.fn()),
        rateLimitRejected: vi.fn(),
        domainEventEmitted: vi.fn(),
        identityProofChecked: vi.fn(),
        identityMergeExecuteCredential: vi.fn(),
        identityMergeInitiateCredential: vi.fn(),
        identityInstallCodeGenerateCredential: vi.fn(),
        identityEnsureArm: vi.fn(),
        identityWalletConflict: vi.fn(),
        identityMergeExecuteWalletSourceUnproven: vi.fn(),
    },
    cronMetrics: {
        skipped: vi.fn(),
        observe: vi.fn((_name: string, run: () => unknown) => run()),
    },
    httpMetrics: new Elysia({ name: "Mock.httpMetrics" }),
    renderMetrics: vi.fn(async () => ""),
    metricsContentType: "text/plain",
    registry: { metrics: vi.fn(async () => "") },
}));

/* -------------------------------------------------------------------------- */
/*                      Business Session Middleware Mock                      */
/* -------------------------------------------------------------------------- */

export const webPushMocks = {
    sendNotification: vi.fn(() => Promise.resolve()),
    setVapidDetails: vi.fn(),
};
vi.mock("web-push", () => webPushMocks);

/* -------------------------------------------------------------------------- */
/*                      FCM HTTP/2 Direct API Mocks                          */
/* -------------------------------------------------------------------------- */

process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id: "mock-project",
    client_email: "mock@mock.iam.gserviceaccount.com",
    private_key: "mock-private-key",
});

export const fcmMocks = {
    sendRequest: vi.fn(),
    tokenErrors: new Map<string, object>(),

    reset() {
        this.sendRequest.mockClear();
        this.tokenErrors.clear();
    },
};

vi.mock("jose", () => {
    const builder = {
        setProtectedHeader: vi.fn(() => builder),
        setIssuer: vi.fn(() => builder),
        setSubject: vi.fn(() => builder),
        setAudience: vi.fn(() => builder),
        setIssuedAt: vi.fn(() => builder),
        setExpirationTime: vi.fn(() => builder),
        sign: vi.fn(() => Promise.resolve("mock-jwt")),
    };
    return {
        importPKCS8: vi.fn(() => Promise.resolve({})),
        SignJWT: vi.fn(() => builder),
    };
});

vi.mock("node:http2", () => {
    type Listener = (...args: unknown[]) => void;

    function createEmitter() {
        const listeners: Record<string, Listener[]> = {};
        return {
            on(event: string, fn: Listener) {
                if (!listeners[event]) {
                    listeners[event] = [];
                }
                listeners[event].push(fn);
                return this;
            },
            emit(event: string, ...args: unknown[]) {
                for (const fn of listeners[event] ?? []) fn(...args);
            },
            removeAllListeners() {
                for (const key of Object.keys(listeners)) {
                    delete listeners[key];
                }
                return this;
            },
        };
    }

    // biome-ignore lint/suspicious/noExplicitAny: Mock session with dynamic properties
    function createSession(): any {
        const session = createEmitter();
        Object.assign(session, {
            closed: false,
            destroyed: false,
            unref: vi.fn(),
            close: vi.fn((cb?: () => void) => {
                // biome-ignore lint/suspicious/noExplicitAny: Mock property assignment
                (session as any).closed = true;
                if (cb) queueMicrotask(cb);
            }),
            destroy: vi.fn(() => {
                // biome-ignore lint/suspicious/noExplicitAny: Mock property assignment
                (session as any).destroyed = true;
            }),
            request: vi.fn(() => {
                const stream = createEmitter();
                Object.assign(stream, {
                    setEncoding: vi.fn(),
                    setTimeout: vi.fn(),
                    destroy: vi.fn(),
                    end: vi.fn((body: string) => {
                        try {
                            const parsed = JSON.parse(body);
                            const token = parsed?.message?.token as string;

                            fcmMocks.sendRequest(token);

                            const errorResponse =
                                fcmMocks.tokenErrors.get(token);
                            const responseBody = errorResponse ?? {
                                name: `projects/mock/messages/0:${Date.now()}`,
                            };

                            queueMicrotask(() => {
                                stream.emit(
                                    "data",
                                    JSON.stringify(responseBody)
                                );
                                stream.emit("end");
                            });
                        } catch {
                            queueMicrotask(() => {
                                stream.emit(
                                    "error",
                                    new Error("Mock: invalid body")
                                );
                            });
                        }
                    }),
                });
                return stream;
            }),
        });
        return session;
    }

    const connectFn = vi.fn(() => createSession());

    return {
        connect: connectFn,
        constants: { NGHTTP2_NO_ERROR: 0 },
    };
});

/* -------------------------------------------------------------------------- */
/*                            Notification Context                            */
/* -------------------------------------------------------------------------- */

export const fcmSenderMocks = {
    send: vi.fn(() => Promise.resolve([])),
};

export const notificationServiceMocks = {
    cleanupExpiredTokens: vi.fn(() => Promise.resolve()),
    sendNotification: vi.fn(() => Promise.resolve()),
};

export const notificationBroadcastRepositoryMocks = {
    create: vi.fn(() =>
        Promise.resolve({ id: "00000000-0000-0000-0000-000000000001" })
    ),
    updateScheduled: vi.fn(() => Promise.resolve(true)),
    listBroadcasts: vi.fn(() => Promise.resolve([] as unknown[])),
    deleteBroadcast: vi.fn(() => Promise.resolve(true)),
};

const notificationMacroMock = new Elysia({ name: "Macro.notification" }).macro({
    cleanupTokens(_isEnabled?: boolean) {
        return {};
    },
});

const AddressPattern = /^0x[a-fA-F0-9]{40}$/;

const SendNotificationTargetsDto = t.Union([
    t.Object({
        wallets: t.Array(
            t.String({
                pattern: AddressPattern.source,
                minLength: 42,
                maxLength: 42,
            })
        ),
    }),
    t.Object({
        filter: t.Partial(
            t.Object({
                merchantIds: t.Array(t.String()),
                interactions: t.Partial(
                    t.Object({
                        min: t.Number(),
                        max: t.Number(),
                    })
                ),
                firstInteractionTimestamp: t.Partial(
                    t.Object({
                        min: t.Number(),
                        max: t.Number(),
                    })
                ),
            })
        ),
    }),
]);

const SendNotificationPayloadDto = t.Object({
    title: t.String(),
    body: t.String(),
    badge: t.Optional(t.String()),
    icon: t.Optional(t.String()),
    lang: t.Optional(t.String()),
    requireInteraction: t.Optional(t.Boolean()),
    silent: t.Optional(t.Boolean()),
    tag: t.Optional(t.String()),
    data: t.Optional(
        t.Object({
            url: t.Optional(t.String()),
        })
    ),
    actions: t.Optional(
        t.Array(
            t.Object({
                action: t.String(),
                title: t.String(),
                icon: t.Optional(t.String()),
            })
        )
    ),
});

vi.mock("../../src/domain/notifications", () => ({
    NotificationContext: {
        services: { notifications: notificationServiceMocks },
        repositories: {
            notificationBroadcast: notificationBroadcastRepositoryMocks,
            notificationSent: {
                findByWallet: vi.fn(() => Promise.resolve([])),
                markOpened: vi.fn(() => Promise.resolve(true)),
            },
        },
    },
    notificationMacro: notificationMacroMock,
    pushTokensTable: {},
    FcmSender: vi.fn(() => fcmSenderMocks),
    SendNotificationPayloadDto,
    SendNotificationTargetsDto,
    PushBroadcastSchema,
}));

vi.mock("../../src/domain/notifications/context", () => ({
    NotificationContext: {
        services: { notifications: notificationServiceMocks },
        repositories: {
            notificationBroadcast: notificationBroadcastRepositoryMocks,
            notificationSent: {
                findByWallet: vi.fn(() => Promise.resolve([])),
                markOpened: vi.fn(() => Promise.resolve(true)),
            },
        },
    },
}));

/* -------------------------------------------------------------------------- */
/*                            Business Domain Mocks                           */
/* -------------------------------------------------------------------------- */

export const dnsCheckRepositoryMocks = {
    getNormalizedDomain: vi.fn((domain: string) => domain),
    getDnsTxtString: vi.fn(
        (_args: { domain: string; owner: Address }) =>
            `frak-business; hash=0x123`
    ),
    isValidDomain: vi.fn(() => Promise.resolve(false)),
};

export const mintRepositoryMocks = {
    precomputeProductId: vi.fn((_domain: string) => BigInt(0)),
    isExistingProduct: vi.fn((_productId: bigint) => Promise.resolve(false)),
    mintProduct: vi.fn(() =>
        Promise.resolve({
            mintTxHash: "0x123" as `0x${string}`,
            productId: BigInt(1),
            interactionResult: undefined,
            bankResult: undefined,
        })
    ),
};

vi.mock("../../src/domain/business/context", () => ({
    BusinessContext: {
        repositories: {
            dnsCheck: dnsCheckRepositoryMocks,
            mint: mintRepositoryMocks,
        },
    },
}));

export const notificationOrchestratorMocks = {
    sendNotifications: vi.fn(() => Promise.resolve()),
    sendPromotionalNotification: vi.fn(() => Promise.resolve()),
    resolveWalletsFromTargets: vi.fn(
        (targets: { wallets?: `0x${string}`[] }, _merchantId: string) =>
            Promise.resolve("wallets" in targets ? (targets.wallets ?? []) : [])
    ),
    processDueScheduledNotifications: vi.fn(() => Promise.resolve()),
};

export const rewardHistoryOrchestratorMocks = {
    getHistory: vi.fn(() => Promise.resolve({ items: [], totalCount: 0 })),
};

vi.mock("../../src/orchestration", () => ({
    OrchestrationContext: {
        orchestrators: {
            notification: notificationOrchestratorMocks,
            rewardHistory: rewardHistoryOrchestratorMocks,
        },
    },
}));

vi.mock("../../src/orchestration/context", () => ({
    OrchestrationContext: {
        orchestrators: {
            notification: notificationOrchestratorMocks,
            rewardHistory: rewardHistoryOrchestratorMocks,
        },
    },
}));

/* -------------------------------------------------------------------------- */
/*                     Helper Functions for Business Session                  */
/* -------------------------------------------------------------------------- */

export function setMockBusinessSession(
    session: { wallet: `0x${string}` } | null
): void {
    if (session === null) {
        JwtContextMock.business.verify.mockResolvedValue(null as never);
    } else {
        JwtContextMock.business.verify.mockResolvedValue(session as never);
    }
}

export function resetMockBusinessSession(): void {
    JwtContextMock.business.verify.mockReset();
    JwtContextMock.business.verify.mockResolvedValue(null as never);
}
