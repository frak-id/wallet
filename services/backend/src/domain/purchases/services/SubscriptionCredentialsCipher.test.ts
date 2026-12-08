import { describe, expect, it, vi } from "vitest";
import { AdminWalletsRepository } from "../../../infrastructure/keys/AdminWalletsRepository";
import {
    SubscriptionCipherIntegrityError,
    SubscriptionCredentialsCipher,
} from "./SubscriptionCredentialsCipher";

const MERCHANT = "merchant-1";

describe("SubscriptionCredentialsCipher", () => {
    const cipher = new SubscriptionCredentialsCipher(
        new AdminWalletsRepository()
    );

    it("round-trips a token without leaving it readable", async () => {
        const blob = await cipher.encrypt("sk_live_secret", MERCHANT);

        expect(blob).not.toContain("sk_live_secret");
        expect(await cipher.decrypt(blob, MERCHANT)).toBe("sk_live_secret");
    });

    it("uses a fresh IV per value", async () => {
        const [a, b] = await Promise.all([
            cipher.encrypt("same", MERCHANT),
            cipher.encrypt("same", MERCHANT),
        ]);

        expect(a).not.toBe(b);
    });

    it("rejects a blob moved to another merchant", async () => {
        const blob = await cipher.encrypt("token", MERCHANT);

        await expect(cipher.decrypt(blob, "merchant-2")).rejects.toBeInstanceOf(
            SubscriptionCipherIntegrityError
        );
    });

    it("rejects a malformed blob", async () => {
        await expect(cipher.decrypt("AAAA", MERCHANT)).rejects.toBeInstanceOf(
            SubscriptionCipherIntegrityError
        );
    });

    it("rejects a blob of an unknown key version", async () => {
        const raw = Buffer.from(
            await cipher.encrypt("token", MERCHANT),
            "base64"
        );
        raw[0] = 99;

        await expect(
            cipher.decrypt(raw.toString("base64"), MERCHANT)
        ).rejects.toBeInstanceOf(SubscriptionCipherIntegrityError);
    });

    it("writes the key version first, so a blob can be told apart from a rotated one", async () => {
        const raw = Buffer.from(
            await cipher.encrypt("token", MERCHANT),
            "base64"
        );

        expect(raw[0]).toBe(1);
    });

    it("does not blame the blob when the key cannot be loaded", async () => {
        const blob = await cipher.encrypt("token", MERCHANT);
        const failing = new AdminWalletsRepository();
        vi.spyOn(failing, "deriveKeyBytes").mockRejectedValue(
            new Error("kms down")
        );

        await expect(
            new SubscriptionCredentialsCipher(failing).decrypt(blob, MERCHANT)
        ).rejects.toThrow("kms down");
    });
});
