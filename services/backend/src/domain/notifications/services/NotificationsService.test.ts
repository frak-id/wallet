import type { Address } from "viem";
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { dbMock, fcmMocks, webPushMocks } from "../../../../test/mock/common";
import { FcmSender } from "./FcmSender";
import { NotificationsService } from "./NotificationsService";

describe("NotificationsService", () => {
    let service: NotificationsService;
    let fcmSender: FcmSender;

    const mockWebPushTokens = [
        {
            id: 1,
            wallet: "0x1234567890abcdef1234567890abcdef12345678",
            type: "web-push" as const,
            endpoint: "https://fcm.googleapis.com/fcm/send/test1",
            keyP256dh: "test-p256dh-key-1",
            keyAuth: "test-auth-key-1",
        },
        {
            id: 2,
            wallet: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
            type: "web-push" as const,
            endpoint: "https://fcm.googleapis.com/fcm/send/test2",
            keyP256dh: "test-p256dh-key-2",
            keyAuth: "test-auth-key-2",
        },
    ];

    const mockFcmTokens = [
        {
            id: 3,
            wallet: "0x1234567890abcdef1234567890abcdef12345678",
            type: "fcm" as const,
            endpoint: "fcm-registration-token-1",
            keyP256dh: null,
            keyAuth: null,
        },
        {
            id: 4,
            wallet: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
            type: "fcm" as const,
            endpoint: "fcm-registration-token-2",
            keyP256dh: null,
            keyAuth: null,
        },
    ];

    const unregisteredError = {
        error: {
            code: 404,
            message: "Requested entity was not found.",
            status: "NOT_FOUND",
            details: [
                {
                    "@type":
                        "type.googleapis.com/google.firebase.fcm.v1.FcmError",
                    errorCode: "UNREGISTERED",
                },
            ],
        },
    };

    beforeAll(() => {
        fcmSender = new FcmSender();

        vi.spyOn(fcmSender, "send").mockImplementation(async ({ tokens }) => {
            for (const t of tokens) {
                fcmMocks.sendRequest(t);
            }
            return tokens.filter((t) => fcmMocks.tokenErrors.has(t));
        });

        service = new NotificationsService(fcmSender);
    });

    beforeEach(() => {
        dbMock.__reset();
        webPushMocks.sendNotification.mockReset();
        fcmMocks.reset();
        dbMock.__setFindManyResponse(() => Promise.resolve(mockWebPushTokens));
        dbMock.__setDeleteResponse(() => Promise.resolve());
    });

    afterAll(() => {
        vi.restoreAllMocks();
    });

    describe("sendNotification", () => {
        it("should handle empty token list gracefully", async () => {
            dbMock.__setFindManyResponse(() => Promise.resolve([]));

            const result = await service.sendNotification({
                wallets: [
                    "0x1234567890abcdef1234567890abcdef12345678",
                ] as Address[],
                payload: {
                    title: "Test Notification",
                    body: "This is a test",
                    icon: "test-icon.png",
                },
            });

            expect(result).toBeUndefined();
            expect(webPushMocks.sendNotification).not.toHaveBeenCalled();
        });

        it("should send web-push notifications for web-push tokens", async () => {
            dbMock.__setFindManyResponse(() =>
                Promise.resolve(mockWebPushTokens)
            );

            const wallets = [
                "0x1234567890abcdef1234567890abcdef12345678",
                "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
            ] as Address[];

            const payload = {
                title: "Test Notification",
                body: "This is a test notification",
                icon: "test-icon.png",
            };

            await service.sendNotification({ wallets, payload });

            expect(webPushMocks.sendNotification).toHaveBeenCalledTimes(2);
        });

        it("should send FCM notifications for FCM tokens", async () => {
            dbMock.__setFindManyResponse(() => Promise.resolve(mockFcmTokens));

            const wallets = [
                "0x1234567890abcdef1234567890abcdef12345678",
                "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
            ] as Address[];

            const payload = {
                title: "Test Notification",
                body: "This is a test notification",
            };

            await service.sendNotification({ wallets, payload });

            expect(fcmMocks.sendRequest).toHaveBeenCalledTimes(2);
            expect(webPushMocks.sendNotification).not.toHaveBeenCalled();
        });

        it("should dispatch to both senders when mixed tokens exist", async () => {
            dbMock.__setFindManyResponse(() =>
                Promise.resolve([...mockWebPushTokens, ...mockFcmTokens])
            );

            const wallets = [
                "0x1234567890abcdef1234567890abcdef12345678",
                "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
            ] as Address[];

            const payload = {
                title: "Test Notification",
                body: "Both channels",
            };

            await service.sendNotification({ wallets, payload });

            expect(webPushMocks.sendNotification).toHaveBeenCalledTimes(2);
            expect(fcmMocks.sendRequest).toHaveBeenCalledTimes(2);
        });

        it("should cleanup invalid FCM tokens after send", async () => {
            dbMock.__setFindManyResponse(() => Promise.resolve(mockFcmTokens));

            fcmMocks.tokenErrors.set(
                "fcm-registration-token-2",
                unregisteredError
            );

            const wallets = [
                "0x1234567890abcdef1234567890abcdef12345678",
            ] as Address[];

            const payload = {
                title: "Test",
                body: "Cleanup test",
            };

            await service.sendNotification({ wallets, payload });

            expect(dbMock.__getDeleteExecuteMock()).toHaveBeenCalled();
        });
    });

    describe("broadcastAndStore", () => {
        const insertedRows = () =>
            vi
                .mocked(dbMock.insert)
                .mock.results.flatMap(({ value }) =>
                    value.values.mock.calls.flatMap(
                        ([rows]: [unknown[]]) => rows
                    )
                );

        it("sends to every token and stores one localised row per wallet", async () => {
            vi.mocked(dbMock.insert).mockClear();
            dbMock.__setFindManyResponse(() =>
                Promise.resolve([
                    { ...mockWebPushTokens[0], locale: "en" },
                    { ...mockWebPushTokens[1], locale: "fr" },
                    { ...mockFcmTokens[0], locale: "en" },
                    { ...mockFcmTokens[1], locale: "fr" },
                ])
            );

            const recipients = await service.broadcastAndStore({
                payload: {
                    en: { title: "New game", body: "Join" },
                    fr: { title: "Nouveau jeu", body: "Participe" },
                },
                type: "game_opened",
            });

            expect(recipients).toBe(2);
            expect(webPushMocks.sendNotification).toHaveBeenCalledTimes(2);
            expect(fcmMocks.sendRequest).toHaveBeenCalledTimes(2);
            expect(insertedRows()).toEqual([
                expect.objectContaining({
                    wallet: mockWebPushTokens[0].wallet,
                    type: "game_opened",
                    title: "New game",
                }),
                expect.objectContaining({
                    wallet: mockWebPushTokens[1].wallet,
                    type: "game_opened",
                    title: "Nouveau jeu",
                }),
            ]);
        });

        it("stores the rows in batches of 1000", async () => {
            vi.mocked(dbMock.insert).mockClear();
            const tokens = Array.from({ length: 2500 }, (_, i) => ({
                ...mockFcmTokens[0],
                id: i,
                wallet: `0x${i.toString(16).padStart(40, "0")}`,
                endpoint: `fcm-token-${i}`,
                locale: "fr",
            }));
            dbMock.__setFindManyResponse(() => Promise.resolve(tokens));

            const recipients = await service.broadcastAndStore({
                payload: { title: "Nouveau jeu", body: "Participe" },
                type: "game_opened",
            });

            expect(recipients).toBe(2500);
            expect(dbMock.insert).toHaveBeenCalledTimes(3);
            expect(insertedRows()).toHaveLength(2500);
        });

        it("keeps storing the next batches when one insert fails", async () => {
            vi.mocked(dbMock.insert).mockClear();
            vi.mocked(dbMock.insert).mockImplementationOnce(
                () =>
                    ({
                        values: vi.fn(() => Promise.reject(new Error("boom"))),
                    }) as never
            );
            const tokens = Array.from({ length: 2500 }, (_, i) => ({
                ...mockFcmTokens[0],
                id: i,
                wallet: `0x${i.toString(16).padStart(40, "0")}`,
                endpoint: `fcm-token-${i}`,
                locale: "fr",
            }));
            dbMock.__setFindManyResponse(() => Promise.resolve(tokens));

            await expect(
                service.broadcastAndStore({
                    payload: { title: "Nouveau jeu", body: "Participe" },
                    type: "game_opened",
                })
            ).resolves.toBe(2500);
            expect(dbMock.insert).toHaveBeenCalledTimes(3);
        });

        it("returns 0 and stores nothing without any token", async () => {
            vi.mocked(dbMock.insert).mockClear();
            dbMock.__setFindManyResponse(() => Promise.resolve([]));

            const recipients = await service.broadcastAndStore({
                payload: { title: "Nouveau jeu", body: "Participe" },
                type: "game_opened",
            });

            expect(recipients).toBe(0);
            expect(dbMock.insert).not.toHaveBeenCalled();
        });
    });

    describe("cleanupExpiredTokens", () => {
        it("should delete expired tokens", async () => {
            await service.cleanupExpiredTokens();

            expect(dbMock.__getDeleteExecuteMock()).toHaveBeenCalled();
        });
    });

    describe("notification chunking", () => {
        it("should handle large numbers of web-push tokens by chunking", async () => {
            const manyTokens = Array.from({ length: 65 }, (_, i) => ({
                id: 100 + i,
                wallet: `0x${i.toString(16).padStart(40, "0")}`,
                type: "web-push" as const,
                endpoint: `https://fcm.googleapis.com/fcm/send/test${i}`,
                keyP256dh: `test-p256dh-key-${i}`,
                keyAuth: `test-auth-key-${i}`,
            }));

            dbMock.__setFindManyResponse(() => Promise.resolve(manyTokens));

            const wallets = manyTokens.map((token) => token.wallet as Address);
            const payload = {
                title: "Test Notification",
                body: "This is a test",
                icon: "test-icon.png",
            };

            await service.sendNotification({ wallets, payload });

            expect(webPushMocks.sendNotification).toHaveBeenCalled();
        });
    });

    describe("stale token cleanup", () => {
        it("should delete web-push tokens that return 410 Gone", async () => {
            const goneError = Object.assign(new Error("Gone"), {
                statusCode: 410,
            });
            webPushMocks.sendNotification
                .mockRejectedValueOnce(goneError)
                .mockResolvedValueOnce(undefined);

            dbMock.__setFindManyResponse(() =>
                Promise.resolve(mockWebPushTokens)
            );

            await service.sendNotification({
                wallets: mockWebPushTokens.map((t) => t.wallet as Address),
                payload: { title: "Test", body: "Gone cleanup" },
            });

            expect(dbMock.__getDeleteExecuteMock()).toHaveBeenCalled();
        });

        it("should delete web-push tokens that return 404", async () => {
            const notFoundError = Object.assign(new Error("Not Found"), {
                statusCode: 404,
            });
            webPushMocks.sendNotification
                .mockRejectedValueOnce(notFoundError)
                .mockResolvedValueOnce(undefined);

            dbMock.__setFindManyResponse(() =>
                Promise.resolve(mockWebPushTokens)
            );

            await service.sendNotification({
                wallets: mockWebPushTokens.map((t) => t.wallet as Address),
                payload: { title: "Test", body: "404 cleanup" },
            });

            expect(dbMock.__getDeleteExecuteMock()).toHaveBeenCalled();
        });

        it("should not delete web-push tokens on transient errors", async () => {
            const transientError = Object.assign(
                new Error("Service Unavailable"),
                { statusCode: 503 }
            );
            webPushMocks.sendNotification.mockRejectedValue(transientError);

            dbMock.__setFindManyResponse(() =>
                Promise.resolve(mockWebPushTokens)
            );

            await service.sendNotification({
                wallets: mockWebPushTokens.map((t) => t.wallet as Address),
                payload: { title: "Test", body: "Transient" },
            });

            expect(dbMock.__getDeleteExecuteMock()).not.toHaveBeenCalled();
        });
    });
});
