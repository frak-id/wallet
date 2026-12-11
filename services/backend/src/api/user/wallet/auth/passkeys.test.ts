import { Elysia, status } from "elysia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getWalletPasskeys = vi.hoisted(() => vi.fn());

vi.mock("@backend-infrastructure", () => ({
    rateLimitMiddleware: () => new Elysia({ name: "test.rateLimit" }),
    sessionContext: new Elysia({ name: "test.sessionContext" })
        .macro({
            withWalletAuthent: {
                resolve({ headers }) {
                    const token = headers["x-wallet-auth"];
                    if (!token) return status(401, "Unauthorized");
                    return { walletSession: { address: token } };
                },
            },
        })
        .as("scoped"),
}));
vi.mock("../../../../orchestration/context", () => ({
    OrchestrationContext: {
        orchestrators: { authenticatorLookup: { getWalletPasskeys } },
    },
}));

import { passkeysRoutes } from "./passkeys";

const WALLET = "0x1111111111111111111111111111111111111111";
const PASSKEY = {
    authenticatorId: "cred-a",
    publicKey: { x: "0x01", y: "0x02" },
};

function get(headers: Record<string, string> = {}) {
    return new Elysia()
        .use(passkeysRoutes)
        .handle(new Request("http://localhost/passkeys", { headers }));
}

describe("GET /passkeys", () => {
    beforeEach(() => {
        getWalletPasskeys.mockReset();
    });

    it("rejects a request without a wallet session", async () => {
        const response = await get();

        expect(response.status).toBe(401);
        expect(getWalletPasskeys).not.toHaveBeenCalled();
    });

    it("returns the passkeys bound to the session wallet", async () => {
        getWalletPasskeys.mockResolvedValue([PASSKEY]);

        const response = await get({ "x-wallet-auth": WALLET });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ passkeys: [PASSKEY] });
        expect(getWalletPasskeys).toHaveBeenCalledWith(WALLET);
    });
});
