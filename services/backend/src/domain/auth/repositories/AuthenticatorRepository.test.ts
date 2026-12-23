import { describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => vi.fn(async () => [{ id: "a-credential" }]));

vi.mock("@backend-infrastructure", () => ({
    getBannedAuthenticatorIds: async () => new Set(["banned-credential"]),
    getLibsqlDb: () => ({
        select: () => ({ from: () => ({ where: rows }) }),
        insert: () => ({
            values: () => ({
                onConflictDoNothing: () => ({ returning: rows }),
            }),
        }),
    }),
}));

import { AuthenticatorRepository } from "./AuthenticatorRepository";

const credential = (id: string) => ({
    _id: id,
    userAgent: "test",
    publicKey: { x: "0x01" as const, y: "0x02" as const },
    credentialPublicKey: "key",
    counter: 0,
    credentialDeviceType: "singleDevice" as const,
    credentialBackedUp: false,
});

describe("AuthenticatorRepository with a banned credential", () => {
    const repository = new AuthenticatorRepository();

    it("treats it as unknown", async () => {
        expect(
            await repository.getByCredentialId("banned-credential")
        ).toBeNull();
        expect(
            await repository.getByCredentialId("a-credential")
        ).not.toBeNull();
    });

    it("refuses to register it", async () => {
        expect(
            await repository.createAuthenticator(
                credential("banned-credential")
            )
        ).toBe(false);
        expect(
            await repository.createAuthenticator(credential("a-credential"))
        ).toBe(true);
    });
});
