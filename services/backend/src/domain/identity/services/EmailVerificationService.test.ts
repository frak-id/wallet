import { beforeEach, describe, expect, it, type Mocked, vi } from "vitest";
// Same relative path the service imports (not the alias, which won't resolve here).
import { resendClient } from "../../../infrastructure/integrations/email";
import type { EmailVerificationCodeSelect } from "../db/schema";
import type { EmailVerificationRepository } from "../repositories/EmailVerificationRepository";
import type { IdentityRepository } from "../repositories/IdentityRepository";
import { EmailVerificationService } from "./EmailVerificationService";

vi.mock("@backend-infrastructure", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    // Transaction simply runs the callback with a throwaway handle — the repo
    // methods are mocked and ignore the `tx` argument.
    db: { transaction: vi.fn(async (cb: (tx: unknown) => unknown) => cb({})) },
}));

vi.mock("../../../infrastructure/integrations/email", () => ({
    buildVerificationEmail: vi.fn(() => ({
        subject: "Verify your email",
        html: "<html></html>",
    })),
    resendClient: { send: vi.fn() },
}));

const GROUP_ID = "group-1";
// Codes are now ambiguity-free uppercase alphanumeric (shared `generateCode`).
const CODE_PATTERN = /^[A-Z0-9]{6}$/;

const challenge = (
    overrides: Partial<EmailVerificationCodeSelect> = {}
): EmailVerificationCodeSelect => ({
    id: "challenge-1",
    groupId: GROUP_ID,
    email: "user@test.com",
    code: "ABC234",
    attempts: 0,
    createdAt: new Date(0),
    lastSentAt: new Date(0),
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
    ...overrides,
});

const createEmailVerificationRepository = () =>
    ({
        findByGroup: vi.fn(),
        claimSendSlot: vi.fn().mockResolvedValue(true),
        storeCode: vi.fn(),
        releaseSendSlot: vi.fn(),
        reserveAttempt: vi.fn(),
        lockUnconsumed: vi.fn().mockResolvedValue({ email: "user@test.com" }),
        consume: vi.fn(),
        deleteExpired: vi.fn(),
    }) as unknown as Mocked<EmailVerificationRepository>;

const createIdentityRepository = () =>
    ({
        findLinkedEmail: vi.fn(),
        confirmEmail: vi.fn(async () => true),
    }) as unknown as Mocked<IdentityRepository>;

describe("EmailVerificationService", () => {
    let emailVerificationRepository: ReturnType<
        typeof createEmailVerificationRepository
    >;
    let identityRepository: ReturnType<typeof createIdentityRepository>;
    let service: EmailVerificationService;

    beforeEach(() => {
        vi.mocked(resendClient.send).mockReset().mockResolvedValue({
            id: "msg-1",
        });
        process.env.FRAK_WALLET_URL = "https://wallet.test";
        emailVerificationRepository = createEmailVerificationRepository();
        identityRepository = createIdentityRepository();
        service = new EmailVerificationService(
            emailVerificationRepository,
            identityRepository
        );
    });

    describe("getEmailStatus", () => {
        it("surfaces an in-flight rotation target as the pending email", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "old@test.com",
                verifiedAt: new Date(),
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    email: "new@test.com",
                    consumedAt: null,
                    expiresAt: new Date(Date.now() + 60_000),
                })
            );

            const status = await service.getEmailStatus(GROUP_ID);

            expect(status).toEqual({
                email: "old@test.com",
                verifiedAt: expect.any(Date),
                pendingEmail: "new@test.com",
            });
        });

        it("returns no pending email when the challenge matches the current email", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "user@test.com",
                verifiedAt: null,
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    email: "user@test.com",
                    consumedAt: null,
                    expiresAt: new Date(Date.now() + 60_000),
                })
            );

            const status = await service.getEmailStatus(GROUP_ID);

            expect(status.pendingEmail).toBeNull();
        });

        it("ignores a consumed or expired challenge for pending", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "old@test.com",
                verifiedAt: new Date(),
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    email: "new@test.com",
                    consumedAt: new Date(),
                    expiresAt: new Date(Date.now() + 60_000),
                })
            );

            const status = await service.getEmailStatus(GROUP_ID);

            expect(status.pendingEmail).toBeNull();
        });
    });

    describe("sendCode", () => {
        it("sends a code to the group's current email", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "user@test.com",
                verifiedAt: null,
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(null);

            const result = await service.sendCode({ groupId: GROUP_ID });

            expect(result).toEqual({ status: "sent" });
            expect(emailVerificationRepository.storeCode).toHaveBeenCalledWith(
                expect.objectContaining({
                    groupId: GROUP_ID,
                    email: "user@test.com",
                    code: expect.stringMatching(CODE_PATTERN),
                })
            );
            expect(resendClient.send).toHaveBeenCalledWith(
                expect.objectContaining({ to: "user@test.com" })
            );
        });

        it("releases the claimed slot and stores nothing when the provider send fails", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "user@test.com",
                verifiedAt: null,
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(null);
            vi.mocked(resendClient.send).mockRejectedValue(
                new Error("resend down")
            );

            await expect(
                service.sendCode({ groupId: GROUP_ID })
            ).rejects.toMatchObject({ code: "EMAIL_SEND_FAILED" });

            const claim =
                emailVerificationRepository.claimSendSlot.mock.calls[0][0];
            expect(
                emailVerificationRepository.releaseSendSlot
            ).toHaveBeenCalledWith({
                groupId: GROUP_ID,
                code: claim.code,
                sentAt: claim.sentAt,
                previousSentAt: new Date(0),
            });
            expect(
                emailVerificationRepository.storeCode
            ).not.toHaveBeenCalled();
        });

        it("claims the resend slot against the debounce before sending", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "user@test.com",
                verifiedAt: null,
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(null);

            await service.sendCode({ groupId: GROUP_ID });

            const claim =
                emailVerificationRepository.claimSendSlot.mock.calls[0][0];
            expect(
                claim.sentAt.getTime() - claim.lastSentBefore.getTime()
            ).toBe(30_000);
            expect(
                emailVerificationRepository.claimSendSlot.mock
                    .invocationCallOrder[0]
            ).toBeLessThan(
                vi.mocked(resendClient.send).mock.invocationCallOrder[0]
            );
        });

        it("throttles without sending when a concurrent send claimed the slot", async () => {
            identityRepository.findLinkedEmail.mockResolvedValue({
                email: "user@test.com",
                verifiedAt: null,
            });
            emailVerificationRepository.findByGroup.mockResolvedValue(null);
            emailVerificationRepository.claimSendSlot.mockResolvedValue(false);

            const result = await service.sendCode({ groupId: GROUP_ID });

            expect(result).toEqual({ status: "throttled", retryAfterSec: 30 });
            expect(resendClient.send).not.toHaveBeenCalled();
            expect(
                emailVerificationRepository.storeCode
            ).not.toHaveBeenCalled();
        });

        it("throttles a resend inside the debounce window", async () => {
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    lastSentAt: new Date(),
                })
            );

            const result = await service.sendCode({ groupId: GROUP_ID });

            expect(result.status).toBe("throttled");
            if (result.status === "throttled") {
                expect(result.retryAfterSec).toBeGreaterThan(0);
                expect(result.retryAfterSec).toBeLessThanOrEqual(30);
            }
            expect(
                emailVerificationRepository.claimSendSlot
            ).not.toHaveBeenCalled();
            expect(resendClient.send).not.toHaveBeenCalled();
        });

        it("sends a code to a new address without attaching it (rotation)", async () => {
            emailVerificationRepository.findByGroup.mockResolvedValue(null);

            const result = await service.sendCode({
                groupId: GROUP_ID,
                email: "New@Test.com",
            });

            expect(result).toEqual({ status: "sent" });
            expect(emailVerificationRepository.storeCode).toHaveBeenCalledWith(
                expect.objectContaining({
                    groupId: GROUP_ID,
                    email: "new@test.com",
                    code: expect.stringMatching(CODE_PATTERN),
                })
            );
            expect(resendClient.send).toHaveBeenCalledWith(
                expect.objectContaining({ to: "new@test.com" })
            );
            expect(identityRepository.confirmEmail).not.toHaveBeenCalled();
            expect(identityRepository.findLinkedEmail).not.toHaveBeenCalled();
        });

        it("resends to the in-flight challenge target when no address is given", async () => {
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    email: "rotating@test.com",
                    lastSentAt: new Date(Date.now() - 60_000),
                    consumedAt: null,
                    expiresAt: new Date(Date.now() + 60_000),
                })
            );

            const result = await service.sendCode({ groupId: GROUP_ID });

            expect(result).toEqual({ status: "sent" });
            expect(resendClient.send).toHaveBeenCalledWith(
                expect.objectContaining({ to: "rotating@test.com" })
            );
            expect(identityRepository.findLinkedEmail).not.toHaveBeenCalled();
        });

        it("throws when there is no email to verify", async () => {
            emailVerificationRepository.findByGroup.mockResolvedValue(null);
            identityRepository.findLinkedEmail.mockResolvedValue(null);

            await expect(
                service.sendCode({ groupId: GROUP_ID })
            ).rejects.toMatchObject({ code: "NO_EMAIL" });
        });
    });

    describe("verifyCode", () => {
        const reserved = { email: "user@test.com", code: "ABC234" };

        it("returns expired when no challenge exists", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(null);
            emailVerificationRepository.findByGroup.mockResolvedValue(null);

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result).toEqual({ status: "expired" });
        });

        it("returns expired for a past-expiry challenge", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(null);
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    expiresAt: new Date(Date.now() - 1_000),
                })
            );

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result).toEqual({ status: "expired" });
        });

        it("returns alreadyVerified for a consumed challenge even past expiry", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(null);
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    consumedAt: new Date(),
                    expiresAt: new Date(Date.now() - 1_000),
                })
            );

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result).toEqual({
                status: "alreadyVerified",
                email: "user@test.com",
            });
            expect(identityRepository.confirmEmail).not.toHaveBeenCalled();
            expect(emailVerificationRepository.consume).not.toHaveBeenCalled();
        });

        it("returns tooManyAttempts and never compares when no attempt could be reserved", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(null);
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({
                    attempts: 5,
                })
            );

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result).toEqual({ status: "tooManyAttempts" });
            expect(
                emailVerificationRepository.lockUnconsumed
            ).not.toHaveBeenCalled();
            expect(identityRepository.confirmEmail).not.toHaveBeenCalled();
        });

        it("reserves the attempt against the cap before comparing", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );

            await service.verifyCode({ groupId: GROUP_ID, code: "ABC234" });

            expect(
                emailVerificationRepository.reserveAttempt
            ).toHaveBeenCalledWith({
                groupId: GROUP_ID,
                now: expect.any(Date),
                maxAttempts: 5,
            });
        });

        it("returns invalid on mismatch without any further write", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ZZZ999",
            });

            expect(result).toEqual({ status: "invalid" });
            expect(
                emailVerificationRepository.lockUnconsumed
            ).not.toHaveBeenCalled();
            expect(identityRepository.confirmEmail).not.toHaveBeenCalled();
        });

        it("matches the code case-insensitively", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "abc234",
            });

            expect(result.status).toBe("verified");
        });

        it("attaches the locked row's email and consumes on a correct code", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );
            emailVerificationRepository.lockUnconsumed.mockResolvedValue({
                email: "locked@test.com",
            });

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result.status).toBe("verified");
            if (result.status === "verified") {
                expect(result.email).toBe("locked@test.com");
                expect(typeof result.verifiedAt).toBe("string");
            }
            expect(
                emailVerificationRepository.lockUnconsumed
            ).toHaveBeenCalledWith(
                { groupId: GROUP_ID, code: "ABC234" },
                expect.anything()
            );
            expect(identityRepository.confirmEmail).toHaveBeenCalledWith(
                GROUP_ID,
                "locked@test.com",
                expect.anything()
            );
            expect(emailVerificationRepository.consume).toHaveBeenCalledWith(
                GROUP_ID,
                expect.anything()
            );
        });

        it("returns alreadyVerified to the loser of two concurrent correct submissions", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );
            emailVerificationRepository.lockUnconsumed
                .mockResolvedValueOnce({ email: "user@test.com" })
                .mockResolvedValueOnce(null);
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({ consumedAt: new Date() })
            );

            const results = await Promise.all([
                service.verifyCode({ groupId: GROUP_ID, code: "ABC234" }),
                service.verifyCode({ groupId: GROUP_ID, code: "ABC234" }),
            ]);

            expect(results.map((r) => r.status).sort()).toEqual([
                "alreadyVerified",
                "verified",
            ]);
            expect(identityRepository.confirmEmail).toHaveBeenCalledTimes(1);
            expect(emailVerificationRepository.consume).toHaveBeenCalledTimes(
                1
            );
        });

        it("returns invalid, not tooManyAttempts, when a concurrent resend replaced the code", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );
            emailVerificationRepository.lockUnconsumed.mockResolvedValue(null);
            emailVerificationRepository.findByGroup.mockResolvedValue(
                challenge({ code: "NEW999", attempts: 0, consumedAt: null })
            );

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result).toEqual({ status: "invalid" });
            expect(identityRepository.confirmEmail).not.toHaveBeenCalled();
        });

        it("returns conflict and writes nothing when the address is owned by another group", async () => {
            emailVerificationRepository.reserveAttempt.mockResolvedValue(
                reserved
            );
            identityRepository.confirmEmail.mockResolvedValue(false);

            const result = await service.verifyCode({
                groupId: GROUP_ID,
                code: "ABC234",
            });

            expect(result).toEqual({
                status: "conflict",
                email: "user@test.com",
            });
            expect(emailVerificationRepository.consume).not.toHaveBeenCalled();
        });
    });
});
