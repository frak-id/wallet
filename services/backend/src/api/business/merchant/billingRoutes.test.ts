import { describe, expect, it, vi } from "vitest";

vi.mock("../../../domain/billing/context", () => ({ BillingContext: {} }));
vi.mock("../../../orchestration/context", () => ({
    OrchestrationContext: { orchestrators: {} },
}));

import { merchantBillingRoutes } from "./billingRoutes";

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const DOCUMENT_ID = "3f1c8d92-5b7e-4a10-9c2d-6e8f0a1b2c3d";

function request(method: string, path: string) {
    return merchantBillingRoutes.handle(
        new Request(`http://localhost${path}`, { method })
    );
}

describe("merchant billing id validation", () => {
    it.each([
        ["GET", `/${MERCHANT_ID}/billing/documents/not-a-uuid/pdf`],
        ["GET", `/not-a-uuid/billing/documents/${DOCUMENT_ID}/pdf`],
        ["GET", "/my/billing/documents"],
        ["DELETE", `/${MERCHANT_ID}/billing/deposits/not-a-uuid`],
        ["DELETE", `/${MERCHANT_ID}/billing/withdrawals/not-a-uuid`],
        ["DELETE", `/not-a-uuid/billing/deposits/${DOCUMENT_ID}`],
    ])("rejects %s %s with a 422 before auth", async (method, path) => {
        const response = await request(method, path);

        expect(response.status).toBe(422);
    });

    it("lets a well-formed id through to auth", async () => {
        const response = await request(
            "GET",
            `/${MERCHANT_ID}/billing/documents/${DOCUMENT_ID}/pdf`
        );

        expect(response.status).toBe(401);
    });
});
