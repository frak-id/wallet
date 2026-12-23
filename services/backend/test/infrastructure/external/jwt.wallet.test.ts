import { describe, expect, it, vi } from "vitest";

vi.unmock("jose");
vi.mock("../../../src/infrastructure/persistence/bannedAuthenticators", () => ({
    getBannedAuthenticatorIds: async () => new Set(["banned-credential"]),
}));

const session = (authenticatorId: string) => ({
    address: "0x1111111111111111111111111111111111111111" as const,
    authenticatorId,
    publicKey: { x: "0x01" as const, y: "0x02" as const },
});

describe("JwtContext.wallet.verify", () => {
    it("accepts a token and refuses one of a banned passkey", async () => {
        const { JwtContext } = await import(
            "../../../src/infrastructure/external/jwt"
        );
        const allowed = await JwtContext.wallet.sign(
            session("allowed-credential")
        );
        const banned = await JwtContext.wallet.sign(
            session("banned-credential")
        );

        expect(await JwtContext.wallet.verify(allowed)).toMatchObject(
            session("allowed-credential")
        );
        expect(await JwtContext.wallet.verify(banned)).toBe(false);
    });
});
