import { beforeEach, describe, expect, it, vi } from "vitest";

const { resolveAndVerifyWebhook, upsertPurchase } = vi.hoisted(() => ({
    resolveAndVerifyWebhook: vi.fn(),
    upsertPurchase: vi.fn(),
}));

vi.mock("./resolveAndVerifyWebhook", () => ({ resolveAndVerifyWebhook }));
vi.mock("../../../../domain/purchases/context", () => ({
    PurchasesContext: { services: {}, repositories: {} },
}));
vi.mock("../../../../orchestration/context", () => ({
    OrchestrationContext: {
        orchestrators: { purchaseWebhook: { upsertPurchase } },
    },
}));

import { merchantApi } from "../index";

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const LEGACY_PRODUCT_ID =
    "0x2bb1aed5bfbd6a0d6aa8ae9d9fc3f04bd35a4f8f60f66b6e4ae7a3e36a3d6c1d";

function postCustom(merchantId: string) {
    return merchantApi.handle(
        new Request(`http://localhost/merchant/${merchantId}/webhook/custom`, {
            method: "POST",
            headers: { "content-type": "text/plain" },
            body: JSON.stringify({ id: "order-1", status: "confirmed" }),
        })
    );
}

describe("merchant webhook identifier validation", () => {
    beforeEach(() => {
        resolveAndVerifyWebhook.mockResolvedValue({
            merchantId: MERCHANT_ID,
            webhook: { id: 7 },
        });
    });

    it.each(["custom", "shopify", "woocommerce", "magento"])(
        "rejects a malformed merchant id on /%s before any lookup",
        async (type) => {
            const response = await merchantApi.handle(
                new Request(
                    `http://localhost/merchant/not-a-uuid/webhook/${type}`,
                    {
                        method: "POST",
                        headers: { "content-type": "text/plain" },
                        body: "{}",
                    }
                )
            );

            expect(response.status).toBe(422);
            expect(resolveAndVerifyWebhook).not.toHaveBeenCalled();
        }
    );

    it("rejects a urn-prefixed uuid that Postgres cannot cast", async () => {
        const response = await postCustom(`urn:uuid:${MERCHANT_ID}`);

        expect(response.status).toBe(422);
        expect(resolveAndVerifyWebhook).not.toHaveBeenCalled();
    });

    it("accepts a merchant uuid", async () => {
        const response = await postCustom(MERCHANT_ID);

        expect(response.status).toBe(200);
        expect(resolveAndVerifyWebhook).toHaveBeenCalledWith(
            expect.objectContaining({ merchantId: MERCHANT_ID })
        );
    });

    it("accepts a legacy hex product id", async () => {
        const response = await postCustom(LEGACY_PRODUCT_ID);

        expect(response.status).toBe(200);
        expect(resolveAndVerifyWebhook).toHaveBeenCalledWith(
            expect.objectContaining({ merchantId: LEGACY_PRODUCT_ID })
        );
    });
});
