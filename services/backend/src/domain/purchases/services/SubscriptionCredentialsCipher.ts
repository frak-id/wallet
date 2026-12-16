import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { AdminWalletsRepository } from "@backend-infrastructure/keys/AdminWalletsRepository";

/** Key derivation label per blob version: rotating a key means adding a version and bumping `CURRENT_VERSION`. */
const KEY_LABELS: Record<number, string> = {
    1: "subscription-credentials-encryption",
};
const CURRENT_VERSION = 1;
const VERSION_BYTES = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** A blob that is malformed, altered, moved to another merchant or encrypted under an unknown key version. */
export class SubscriptionCipherIntegrityError extends Error {
    constructor() {
        super("Subscription credentials failed their integrity check");
        this.name = "SubscriptionCipherIntegrityError";
    }
}

/**
 * AES-256-GCM, base64 of key version (1B) ‖ iv (12B) ‖ ciphertext ‖ tag (16B).
 * The merchant id is authenticated, so a blob moved to another merchant fails.
 */
export class SubscriptionCredentialsCipher {
    constructor(
        private readonly adminWalletsRepository: AdminWalletsRepository
    ) {}

    private async key(version: number): Promise<Buffer> {
        const label = KEY_LABELS[version];
        if (!label) throw new SubscriptionCipherIntegrityError();
        return Buffer.from(
            await this.adminWalletsRepository.deriveKeyBytes(label)
        );
    }

    async encrypt(plaintext: string, merchantId: string): Promise<string> {
        const iv = randomBytes(IV_BYTES);
        const cipher = createCipheriv(
            "aes-256-gcm",
            await this.key(CURRENT_VERSION),
            iv
        );
        cipher.setAAD(Buffer.from(merchantId));
        const ciphertext = Buffer.concat([
            cipher.update(plaintext, "utf8"),
            cipher.final(),
        ]);
        return Buffer.concat([
            Buffer.from([CURRENT_VERSION]),
            iv,
            ciphertext,
            cipher.getAuthTag(),
        ]).toString("base64");
    }

    /**
     * Throws `SubscriptionCipherIntegrityError` for a bad blob. A key that cannot
     * be loaded throws its own error, which is not a verdict on the blob.
     */
    async decrypt(blob: string, merchantId: string): Promise<string> {
        const raw = Buffer.from(blob, "base64");
        if (raw.length < VERSION_BYTES + IV_BYTES + TAG_BYTES) {
            throw new SubscriptionCipherIntegrityError();
        }
        const key = await this.key(raw[0] ?? 0);
        try {
            const ivEnd = VERSION_BYTES + IV_BYTES;
            const decipher = createDecipheriv(
                "aes-256-gcm",
                key,
                raw.subarray(VERSION_BYTES, ivEnd)
            );
            decipher.setAAD(Buffer.from(merchantId));
            decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES));
            return Buffer.concat([
                decipher.update(raw.subarray(ivEnd, raw.length - TAG_BYTES)),
                decipher.final(),
            ]).toString("utf8");
        } catch {
            throw new SubscriptionCipherIntegrityError();
        }
    }
}
