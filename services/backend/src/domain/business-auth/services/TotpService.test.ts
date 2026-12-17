import { sha256Hex } from "@backend-utils";
import * as OTPAuth from "otpauth";
import { beforeEach, describe, expect, it, type Mocked, vi } from "vitest";
import { AdminWalletsRepository } from "../../../infrastructure/keys/AdminWalletsRepository";
import type { BusinessAccountSelect } from "../db/schema";
import type { BusinessAccountRepository } from "../repositories/BusinessAccountRepository";
import { TWO_FACTOR_LOCKOUT } from "./attemptGuard";
import { TotpService } from "./TotpService";

// MASTER_KEY_SECRET is set by the global vitest-setup.

const ACCOUNT_ID = "acc-1";

const account = (
    overrides: Partial<BusinessAccountSelect> = {}
): BusinessAccountSelect => ({
    id: ACCOUNT_ID,
    email: null,
    emailVerifiedAt: null,
    passwordHash: null,
    shopifyUserId: null,
    shopifyShopDomain: null,
    walletAddress: null,
    totpSecretEnc: null,
    totpActivatedAt: null,
    totpRecoveryCodesHash: null,
    twoFactorAttempts: 0,
    twoFactorWindowStartedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
});

const createRepository = () =>
    ({
        findById: vi.fn(),
        setPendingTotp: vi.fn(),
        activateTotp: vi.fn().mockResolvedValue(true),
        consumeTotpRecoveryCode: vi.fn().mockResolvedValue(false),
        reserveTwoFactorAttempt: vi.fn().mockResolvedValue(true),
        resetTwoFactorAttempts: vi.fn(),
    }) as unknown as Mocked<BusinessAccountRepository>;

describe("TotpService", () => {
    let repository: ReturnType<typeof createRepository>;
    let service: TotpService;

    beforeEach(() => {
        repository = createRepository();
        service = new TotpService(repository, new AdminWalletsRepository());
    });

    describe("setup", () => {
        it("persists an encrypted secret and returns the otpauth URI", async () => {
            repository.findById.mockResolvedValue(null);

            const result = await service.setup({
                accountId: ACCOUNT_ID,
                accountLabel: "user@test.com",
            });

            expect(result.otpauthUri).toContain("otpauth://totp/");
            expect(result.otpauthUri).toContain("Frak%20Business");

            const stored = repository.setPendingTotp.mock.calls[0][0];
            expect(stored.encryptedSecret).toMatch(/^0x[0-9a-f]+$/);
            // iv (12) + secret (20) + tag (16) = 48 bytes = 96 hex chars
            expect(stored.encryptedSecret.length).toBe(2 + 96);
        });

        it("refuses to overwrite an activated enrollment", async () => {
            repository.findById.mockResolvedValue(
                account({
                    totpActivatedAt: new Date(),
                })
            );

            // Typed conflict (§1.6 / M5), not a bare Error.
            await expect(
                service.setup({
                    accountId: ACCOUNT_ID,
                    accountLabel: "user@test.com",
                })
            ).rejects.toMatchObject({
                status: 409,
                code: "TOTP_ALREADY_ACTIVATED",
            });
        });
    });

    describe("activate + verify (encrypt/decrypt roundtrip)", () => {
        /**
         * Full roundtrip: run setup to get a stored encrypted secret, extract
         * the plaintext secret from the otpauth URI, compute a valid TOTP,
         * then activate and verify against the encrypted-at-rest secret.
         */
        async function setupWithSecret() {
            repository.findById.mockResolvedValue(null);
            const { otpauthUri } = await service.setup({
                accountId: ACCOUNT_ID,
                accountLabel: "user@test.com",
            });
            const encryptedSecret =
                repository.setPendingTotp.mock.calls[0][0].encryptedSecret;

            // Decode the base32 secret from the otpauth URI
            const secretParam = new URL(otpauthUri).searchParams.get(
                "secret"
            ) as string;
            return {
                encryptedSecret,
                secret: OTPAuth.Secret.fromBase32(secretParam),
            };
        }

        it("activates with a valid code and returns 8 recovery codes", async () => {
            const { encryptedSecret, secret } = await setupWithSecret();
            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: null,
                    totpRecoveryCodesHash: null,
                })
            );

            const code = generateCode(secret);
            const result = await service.activate({
                accountId: ACCOUNT_ID,
                code,
            });

            expect(result).not.toBeNull();
            expect(result?.recoveryCodes).toHaveLength(8);
            for (const rc of result?.recoveryCodes ?? []) {
                expect(rc).toMatch(/^[0-9a-f]{10}$/);
            }
            const activated = repository.activateTotp.mock.calls[0][0];
            expect(activated.recoveryCodesHash).toHaveLength(8);
            // Stored hashes never equal the raw codes
            expect(activated.recoveryCodesHash).not.toEqual(
                result?.recoveryCodes
            );
        });

        it("returns null when a concurrent activation won the conditional write", async () => {
            const { encryptedSecret, secret } = await setupWithSecret();
            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: null,
                    totpRecoveryCodesHash: null,
                })
            );
            // The repository's `WHERE totp_activated_at IS NULL` predicate
            // made another call the winner — the loser must not surface a
            // second (clobbered) recovery-code set.
            repository.activateTotp.mockResolvedValue(false);

            const result = await service.activate({
                accountId: ACCOUNT_ID,
                code: generateCode(secret),
            });
            expect(result).toBeNull();
        });

        it("rejects activation with a wrong code", async () => {
            const { encryptedSecret } = await setupWithSecret();
            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: null,
                    totpRecoveryCodesHash: null,
                })
            );

            const result = await service.activate({
                accountId: ACCOUNT_ID,
                code: "000000",
            });
            expect(result).toBeNull();
        });

        it("verifies a valid code on an activated enrollment", async () => {
            const { encryptedSecret, secret } = await setupWithSecret();
            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: new Date(),
                    totpRecoveryCodesHash: [],
                })
            );

            const code = generateCode(secret);
            expect(await service.verify({ accountId: ACCOUNT_ID, code })).toBe(
                true
            );
            expect(
                await service.verify({ accountId: ACCOUNT_ID, code: "000000" })
            ).toBe(false);
        });

        it("refuses to verify a non-activated enrollment", async () => {
            const { encryptedSecret, secret } = await setupWithSecret();
            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: null,
                    totpRecoveryCodesHash: null,
                })
            );

            const code = generateCode(secret);
            expect(await service.verify({ accountId: ACCOUNT_ID, code })).toBe(
                false
            );
        });
    });

    describe("recovery codes", () => {
        it("accepts and consumes a recovery code (single-use)", async () => {
            // Build a real enrollment to get a valid encrypted secret
            repository.findById.mockResolvedValue(null);
            await service.setup({
                accountId: ACCOUNT_ID,
                accountLabel: "user@test.com",
            });
            const encryptedSecret =
                repository.setPendingTotp.mock.calls[0][0].encryptedSecret;

            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: new Date(),
                    totpRecoveryCodesHash: [sha256Hex("aabbccddee")],
                    twoFactorAttempts: 0,
                    twoFactorWindowStartedAt: null,
                })
            );
            // Matching + single-use consumption is now atomic in the repo
            // (§1.7): the service just delegates and trusts the boolean.
            repository.consumeTotpRecoveryCode.mockImplementation(
                async (_id: string, hash: string) =>
                    hash === sha256Hex("aabbccddee")
            );

            expect(
                await service.verify({
                    accountId: ACCOUNT_ID,
                    code: "aabbccddee",
                })
            ).toBe(true);
            expect(repository.consumeTotpRecoveryCode).toHaveBeenCalledWith(
                ACCOUNT_ID,
                sha256Hex("aabbccddee")
            );
            expect(repository.resetTwoFactorAttempts).toHaveBeenCalled();

            expect(
                await service.verify({
                    accountId: ACCOUNT_ID,
                    code: "0000000000",
                })
            ).toBe(false);
        });
    });

    describe("lockout + failure accounting (§1.8 / §1.7)", () => {
        /** Build a real activated enrollment so `verifyCode` can decrypt. */
        async function setupSecret() {
            repository.findById.mockResolvedValue(null);
            await service.setup({
                accountId: ACCOUNT_ID,
                accountLabel: "user@test.com",
            });
            return repository.setPendingTotp.mock.calls[0][0].encryptedSecret;
        }

        it("throws TWO_FACTOR_LOCKED without checking the code when no attempt could be reserved", async () => {
            const encryptedSecret = await setupSecret();
            repository.findById.mockResolvedValue(
                account({
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: new Date(),
                    totpRecoveryCodesHash: [sha256Hex("aabbccddee")],
                })
            );
            repository.reserveTwoFactorAttempt.mockResolvedValue(false);

            await expect(
                service.verify({ accountId: ACCOUNT_ID, code: "aabbccddee" })
            ).rejects.toMatchObject({
                status: 429,
                code: "TWO_FACTOR_LOCKED",
            });
            expect(repository.consumeTotpRecoveryCode).not.toHaveBeenCalled();
            expect(repository.resetTwoFactorAttempts).not.toHaveBeenCalled();
        });

        it("reserves the attempt against the windowed ceiling before checking", async () => {
            const encryptedSecret = await setupSecret();
            repository.findById.mockResolvedValue(
                account({
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: new Date(),
                    totpRecoveryCodesHash: [],
                })
            );

            expect(
                await service.verify({ accountId: ACCOUNT_ID, code: "000000" })
            ).toBe(false);

            const reservation =
                repository.reserveTwoFactorAttempt.mock.calls[0][0];
            expect(reservation.accountId).toBe(ACCOUNT_ID);
            expect(reservation.maxAttempts).toBe(
                TWO_FACTOR_LOCKOUT.MAX_ATTEMPTS
            );
            expect(
                reservation.now.getTime() -
                    reservation.windowStartedBefore.getTime()
            ).toBe(TWO_FACTOR_LOCKOUT.WINDOW_MS);
            expect(
                repository.reserveTwoFactorAttempt.mock.invocationCallOrder[0]
            ).toBeLessThan(
                repository.consumeTotpRecoveryCode.mock.invocationCallOrder[0]
            );
            expect(repository.resetTwoFactorAttempts).not.toHaveBeenCalled();
        });

        it("skips the lockout counter for a non-activated enrollment", async () => {
            repository.findById.mockResolvedValue(
                account({ totpSecretEnc: "0xdead", totpActivatedAt: null })
            );

            expect(
                await service.verify({ accountId: ACCOUNT_ID, code: "000000" })
            ).toBe(false);
            expect(repository.reserveTwoFactorAttempt).not.toHaveBeenCalled();
        });

        it("consumes a recovery code exactly once (double-spend safe)", async () => {
            const encryptedSecret = await setupSecret();
            repository.findById.mockResolvedValue(
                account({
                    id: ACCOUNT_ID,
                    totpSecretEnc: encryptedSecret,
                    totpActivatedAt: new Date(),
                    totpRecoveryCodesHash: [sha256Hex("aabbccddee")],
                    twoFactorAttempts: 0,
                    twoFactorWindowStartedAt: null,
                })
            );
            // The atomic conditional UPDATE succeeds once, then the row is gone
            // — a replay of the same code returns false (§1.7).
            repository.consumeTotpRecoveryCode
                .mockResolvedValueOnce(true)
                .mockResolvedValueOnce(false);

            expect(
                await service.verify({
                    accountId: ACCOUNT_ID,
                    code: "aabbccddee",
                })
            ).toBe(true);
            expect(
                await service.verify({
                    accountId: ACCOUNT_ID,
                    code: "aabbccddee",
                })
            ).toBe(false);
            expect(repository.reserveTwoFactorAttempt).toHaveBeenCalledTimes(2);
            expect(repository.resetTwoFactorAttempts).toHaveBeenCalledTimes(1);
        });
    });
});

function generateCode(secret: OTPAuth.Secret): string {
    return new OTPAuth.TOTP({
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret,
    }).generate();
}
