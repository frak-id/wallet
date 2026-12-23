/** @jsxImportSource react */
import { renderHook } from "@testing-library/react";
import { vi } from "vitest";
import { beforeEach, describe, expect, test } from "@/tests/vitest-fixtures";
import { useClaimRecoveredWallet } from "./useClaimRecoveredWallet";

const { mockLogin, mockRecover } = vi.hoisted(() => ({
    mockLogin: vi.fn(),
    mockRecover: vi.fn(),
}));

vi.mock("@frak-labs/wallet-shared", async (importOriginal) => {
    const original =
        await importOriginal<typeof import("@frak-labs/wallet-shared")>();
    return {
        ...original,
        authenticatedWalletApi: { auth: { recover: { post: mockRecover } } },
        useLogin: () => ({ login: mockLogin }),
    };
});

const params = {
    wallet: "0x1111111111111111111111111111111111111111",
    credential: {
        id: "cred-id",
        publicKey: { x: "0x1", y: "0x2", prefix: 4 },
        raw: "base64-raw",
    },
} as never;

describe("useClaimRecoveredWallet", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    test("should log in with the passkey when an earlier claim saved it", async ({
        queryWrapper,
    }) => {
        const session = { address: "0x123", token: "token" };
        mockRecover.mockResolvedValue({ data: null, error: { status: 409 } });
        mockLogin.mockResolvedValue(session);

        const { result } = renderHook(() => useClaimRecoveredWallet(), {
            wrapper: queryWrapper.wrapper,
        });

        await expect(
            result.current.claimRecoveredWalletAsync(params)
        ).resolves.toEqual(session);
        expect(mockLogin).toHaveBeenCalledWith({
            allowedCredentialIds: ["cred-id"],
        });
    });

    test("should not log in when the claim is refused", async ({
        queryWrapper,
    }) => {
        const refused = { status: 403 };
        mockRecover.mockResolvedValue({ data: null, error: refused });

        const { result } = renderHook(() => useClaimRecoveredWallet(), {
            wrapper: queryWrapper.wrapper,
        });

        await expect(
            result.current.claimRecoveredWalletAsync(params)
        ).rejects.toEqual(refused);
        expect(mockLogin).not.toHaveBeenCalled();
    });
});
