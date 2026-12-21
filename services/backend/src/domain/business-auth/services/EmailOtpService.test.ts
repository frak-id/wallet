import { sha256Hex } from "@backend-utils";
import { beforeEach, describe, expect, it, type Mocked, vi } from "vitest";
import {
    buildSecurityCodeEmail,
    resendClient,
} from "../../../infrastructure/integrations/email";
import type { BusinessEmailCodeSelect } from "../db/schema";
import type { BusinessEmailCodeRepository } from "../repositories/BusinessEmailCodeRepository";
import { EMAIL_OTP, EmailOtpService } from "./EmailOtpService";

vi.mock("@backend-infrastructure", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../infrastructure/integrations/email", () => ({
    buildSecurityCodeEmail: vi.fn(() => ({
        subject: "Security code",
        html: "<html></html>",
    })),
    resendClient: { send: vi.fn() },
}));

const ACCOUNT_ID = "acc-1";

const createRepository = () =>
    ({
        find: vi.fn(),
        claimSendSlot: vi.fn().mockResolvedValue(true),
        storeCode: vi.fn(),
        releaseSendSlot: vi.fn(),
        reserveAttempt: vi.fn(),
        consume: vi.fn().mockResolvedValue(true),
    }) as unknown as Mocked<BusinessEmailCodeRepository>;

const row = (
    overrides: Partial<BusinessEmailCodeSelect>
): BusinessEmailCodeSelect =>
    ({
        id: "row-1",
        accountId: ACCOUNT_ID,
        purpose: "second_factor",
        codeHash: "irrelevant",
        attempts: 0,
        createdAt: new Date(),
        lastSentAt: new Date(Date.now() - EMAIL_OTP.RESEND_DEBOUNCE_MS - 1000),
        sendCount: 1,
        sendWindowStartedAt: new Date(Date.now() - 1000),
        expiresAt: new Date(Date.now() + EMAIL_OTP.CODE_TTL_MS),
        consumedAt: null,
        ...overrides,
    }) as BusinessEmailCodeSelect;

describe("EmailOtpService", () => {
    let repository: ReturnType<typeof createRepository>;
    let service: EmailOtpService;

    beforeEach(() => {
        vi.mocked(resendClient.send)
            .mockReset()
            .mockResolvedValue({ id: "msg-1" });
        repository = createRepository();
        service = new EmailOtpService(repository);
    });

    describe("sendCode", () => {
        it("maps the password_reset purpose to its email intent (§P1)", async () => {
            repository.find.mockResolvedValue(null);

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "password_reset",
            });

            expect(result).toEqual({ status: "sent" });
            expect(vi.mocked(buildSecurityCodeEmail)).toHaveBeenCalledWith(
                expect.objectContaining({ intent: "reset your password" })
            );
            expect(repository.storeCode).toHaveBeenCalledWith(
                expect.objectContaining({ purpose: "password_reset" })
            );
        });

        it("passes a verify-email deep link for the email_verify purpose", async () => {
            repository.find.mockResolvedValue(null);
            const previous = process.env.BUSINESS_URL;
            process.env.BUSINESS_URL = "https://biz.frak.id";

            await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "email_verify",
            });

            expect(vi.mocked(buildSecurityCodeEmail)).toHaveBeenCalledWith(
                expect.objectContaining({
                    intent: "verify your email",
                    link: expect.stringMatching(
                        /^https:\/\/biz\.frak\.id\/verify-email#code=\d{6}$/
                    ),
                })
            );

            process.env.BUSINESS_URL = previous;
        });

        it("binds the stored email_link hash to the target address", async () => {
            repository.find.mockResolvedValue(null);

            await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "new@test.com",
                purpose: "email_link",
                boundEmail: "new@test.com",
            });

            expect(vi.mocked(buildSecurityCodeEmail)).toHaveBeenCalledWith(
                expect.objectContaining({
                    intent: "verify your email",
                    link: undefined,
                })
            );
            const emailParams = vi.mocked(buildSecurityCodeEmail).mock
                .lastCall?.[0];
            const boundHash = sha256Hex(`new@test.com:${emailParams?.code}`);
            expect(repository.claimSendSlot.mock.calls[0][0].codeHash).toBe(
                boundHash
            );
            expect(repository.storeCode.mock.calls[0][0].codeHash).toBe(
                boundHash
            );
        });

        it("sends no link for password_reset (no landing flow yet)", async () => {
            repository.find.mockResolvedValue(null);

            await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "password_reset",
            });

            expect(vi.mocked(buildSecurityCodeEmail)).toHaveBeenCalledWith(
                expect.objectContaining({ link: undefined })
            );
        });

        it("sends a 6-digit code and persists its hash (not the code)", async () => {
            repository.find.mockResolvedValue(null);

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            expect(result).toEqual({ status: "sent" });
            expect(resendClient.send).toHaveBeenCalledWith(
                expect.objectContaining({ to: "user@test.com" })
            );
            const stored = repository.storeCode.mock.calls[0][0];
            expect(stored.codeHash).toMatch(/^[0-9a-f]{64}$/);
            expect(repository.claimSendSlot.mock.calls[0][0].codeHash).toBe(
                stored.codeHash
            );
        });

        it("throttles within the resend debounce window", async () => {
            repository.find.mockResolvedValue(
                row({ lastSentAt: new Date(Date.now() - 10_000) })
            );

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            expect(result.status).toBe("throttled");
            expect(resendClient.send).not.toHaveBeenCalled();
            expect(repository.claimSendSlot).not.toHaveBeenCalled();
        });

        it("throttles after the hourly send cap is reached, independent of the debounce", async () => {
            repository.find.mockResolvedValue(
                row({
                    lastSentAt: new Date(
                        Date.now() - EMAIL_OTP.RESEND_DEBOUNCE_MS - 1000
                    ),
                    sendCount: EMAIL_OTP.MAX_SENDS_PER_WINDOW,
                    sendWindowStartedAt: new Date(Date.now() - 5000),
                })
            );

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            expect(result.status).toBe("throttled");
            expect(resendClient.send).not.toHaveBeenCalled();
            expect(repository.claimSendSlot).not.toHaveBeenCalled();
        });

        it("lets the send through once the hourly window has elapsed", async () => {
            repository.find.mockResolvedValue(
                row({
                    lastSentAt: new Date(
                        Date.now() - EMAIL_OTP.RESEND_DEBOUNCE_MS - 1000
                    ),
                    sendCount: EMAIL_OTP.MAX_SENDS_PER_WINDOW,
                    sendWindowStartedAt: new Date(
                        Date.now() - EMAIL_OTP.SEND_WINDOW_MS - 1000
                    ),
                })
            );

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            expect(result).toEqual({ status: "sent" });
        });

        it("claims the send slot atomically with the debounce and hourly cap before sending", async () => {
            repository.find.mockResolvedValue(null);

            await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            const claim = repository.claimSendSlot.mock.calls[0][0];
            const sentAt = claim.sentAt.getTime();
            expect(sentAt - claim.lastSentBefore.getTime()).toBe(
                EMAIL_OTP.RESEND_DEBOUNCE_MS
            );
            expect(sentAt - claim.windowStartedBefore.getTime()).toBe(
                EMAIL_OTP.SEND_WINDOW_MS
            );
            expect(claim.maxSendsPerWindow).toBe(
                EMAIL_OTP.MAX_SENDS_PER_WINDOW
            );
            expect(
                repository.claimSendSlot.mock.invocationCallOrder[0]
            ).toBeLessThan(
                vi.mocked(resendClient.send).mock.invocationCallOrder[0]
            );
        });

        it("throttles without sending when a concurrent send claimed the slot", async () => {
            repository.find.mockResolvedValue(null);
            repository.claimSendSlot.mockResolvedValue(false);

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            expect(result).toEqual({
                status: "throttled",
                retryAfterSec: EMAIL_OTP.RESEND_DEBOUNCE_MS / 1000,
            });
            expect(resendClient.send).not.toHaveBeenCalled();
            expect(repository.storeCode).not.toHaveBeenCalled();
        });

        it("hints the hourly-cap wait when the send that won the race used the last slot", async () => {
            const windowStartedAt = new Date(Date.now() - 10 * 60_000);
            repository.find
                .mockResolvedValueOnce(
                    row({
                        sendCount: EMAIL_OTP.MAX_SENDS_PER_WINDOW - 1,
                        sendWindowStartedAt: windowStartedAt,
                    })
                )
                .mockResolvedValueOnce(
                    row({
                        lastSentAt: new Date(),
                        sendCount: EMAIL_OTP.MAX_SENDS_PER_WINDOW,
                        sendWindowStartedAt: windowStartedAt,
                    })
                );
            repository.claimSendSlot.mockResolvedValue(false);

            const result = await service.sendCode({
                accountId: ACCOUNT_ID,
                email: "user@test.com",
                purpose: "second_factor",
            });

            expect(result.status).toBe("throttled");
            if (result.status === "throttled") {
                expect(result.retryAfterSec).toBeGreaterThan(49 * 60);
                expect(result.retryAfterSec).toBeLessThanOrEqual(50 * 60);
            }
        });

        it("releases the claimed slot and stores nothing when the provider send fails", async () => {
            const previousSentAt = new Date(
                Date.now() - EMAIL_OTP.RESEND_DEBOUNCE_MS - 1000
            );
            repository.find.mockResolvedValue(
                row({ lastSentAt: previousSentAt })
            );
            vi.mocked(resendClient.send).mockRejectedValue(new Error("boom"));

            await expect(
                service.sendCode({
                    accountId: ACCOUNT_ID,
                    email: "user@test.com",
                    purpose: "second_factor",
                })
            ).rejects.toMatchObject({ code: "EMAIL_SEND_FAILED" });

            const claim = repository.claimSendSlot.mock.calls[0][0];
            expect(repository.releaseSendSlot).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                codeHash: claim.codeHash,
                sentAt: claim.sentAt,
                previousSentAt,
            });
            expect(repository.storeCode).not.toHaveBeenCalled();
        });
    });

    describe("verifyCode", () => {
        // Same hashing as the service (sha256 of the trimmed code).
        const hashOf = (code: string) => sha256Hex(code.trim());

        it("verifies a matching code and consumes it conditionally", async () => {
            repository.reserveAttempt.mockResolvedValue({
                codeHash: hashOf("123456"),
            });

            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: "123456",
            });

            expect(result.status).toBe("verified");
            expect(repository.reserveAttempt).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                now: expect.any(Date),
                maxAttempts: EMAIL_OTP.MAX_VERIFY_ATTEMPTS,
            });
            expect(repository.consume).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                codeHash: hashOf("123456"),
            });
        });

        it("normalizes whitespace on the provided code", async () => {
            repository.reserveAttempt.mockResolvedValue({
                codeHash: hashOf("123456"),
            });
            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: " 123456 ",
            });
            expect(result.status).toBe("verified");
        });

        it("returns invalid on a wrong code without any further write", async () => {
            repository.reserveAttempt.mockResolvedValue({ codeHash: "nope" });
            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: "123456",
            });
            expect(result.status).toBe("invalid");
            expect(repository.consume).not.toHaveBeenCalled();
        });

        it("never compares or consumes when no attempt could be reserved", async () => {
            repository.reserveAttempt.mockResolvedValue(null);
            repository.find.mockResolvedValue(
                row({
                    codeHash: hashOf("123456"),
                    attempts: EMAIL_OTP.MAX_VERIFY_ATTEMPTS,
                })
            );

            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: "123456",
            });

            expect(result.status).toBe("tooManyAttempts");
            expect(repository.consume).not.toHaveBeenCalled();
        });

        it("returns expired when no attempt could be reserved on a past-expiry code", async () => {
            repository.reserveAttempt.mockResolvedValue(null);
            repository.find.mockResolvedValue(
                row({ expiresAt: new Date(Date.now() - 1000) })
            );
            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: "123456",
            });
            expect(result.status).toBe("expired");
        });

        it("returns expired when no attempt could be reserved on a consumed code", async () => {
            repository.reserveAttempt.mockResolvedValue(null);
            repository.find.mockResolvedValue(row({ consumedAt: new Date() }));
            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: "123456",
            });
            expect(result.status).toBe("expired");
        });

        it("returns expired when no challenge exists", async () => {
            repository.reserveAttempt.mockResolvedValue(null);
            repository.find.mockResolvedValue(null);
            const result = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "second_factor",
                code: "123456",
            });
            expect(result.status).toBe("expired");
        });

        it("verifies an email-bound code only for the address it was sent to", async () => {
            repository.reserveAttempt.mockResolvedValue({
                codeHash: hashOf("victim@test.com:123456"),
            });
            repository.consume.mockResolvedValue(true);

            const replayed = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "email_link",
                code: "123456",
                boundEmail: "other@test.com",
            });
            const bound = await service.verifyCode({
                accountId: ACCOUNT_ID,
                purpose: "email_link",
                code: "123456",
                boundEmail: "victim@test.com",
            });

            expect(replayed.status).toBe("invalid");
            expect(bound.status).toBe("verified");
            expect(repository.consume).toHaveBeenCalledTimes(1);
            expect(repository.consume).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                purpose: "email_link",
                codeHash: hashOf("victim@test.com:123456"),
            });
        });

        it("verifies two concurrent correct submissions exactly once", async () => {
            repository.reserveAttempt.mockResolvedValue({
                codeHash: hashOf("123456"),
            });
            repository.consume
                .mockResolvedValueOnce(true)
                .mockResolvedValueOnce(false);

            const results = await Promise.all([
                service.verifyCode({
                    accountId: ACCOUNT_ID,
                    purpose: "second_factor",
                    code: "123456",
                }),
                service.verifyCode({
                    accountId: ACCOUNT_ID,
                    purpose: "second_factor",
                    code: "123456",
                }),
            ]);

            expect(results.map((r) => r.status).sort()).toEqual([
                "expired",
                "verified",
            ]);
        });
    });
});
