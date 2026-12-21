import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    type MockInstance,
    vi,
} from "vitest";

vi.mock("@frak-labs/app-essentials", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    isRunningLocally: false,
}));

import { MerchantContext } from "../../../domain/merchant/context";
import { userMerchantApi } from "./index";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let nextMerchant = 0;
let merchantId: string;

function resolve(origin?: string) {
    return userMerchantApi.handle(
        new Request(
            `http://localhost/merchant/resolve?merchantId=${merchantId}`,
            {
                headers: origin === undefined ? {} : { origin },
            }
        )
    );
}

describe("GET /merchant/resolve records that the merchant's site runs the SDK", () => {
    let recordSeen: MockInstance<
        typeof MerchantContext.repositories.sdkActivity.recordSeen
    >;

    beforeEach(() => {
        nextMerchant += 1;
        merchantId = `00000000-0000-4000-8000-${String(nextMerchant).padStart(12, "0")}`;
        recordSeen = vi
            .spyOn(MerchantContext.repositories.sdkActivity, "recordSeen")
            .mockResolvedValue(undefined);
        vi.spyOn(MerchantContext.services.resolve, "resolve").mockResolvedValue(
            {
                merchantId,
                productId: "0x1234",
                name: "Shop",
                domain: "shop.example",
                allowedDomains: ["shop.example", "legacy.example"],
            }
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it.each([
        ["the plain domain", "https://shop.example"],
        ["a www. variant", "https://www.shop.example"],
        ["an allowedDomains entry", "https://legacy.example"],
    ])("records a sighting for %s", async (_name, origin) => {
        const response = await resolve(origin);

        expect(response.status).toBe(200);
        expect(recordSeen).toHaveBeenCalledTimes(1);
        expect(recordSeen).toHaveBeenCalledWith(merchantId, expect.any(Date));
    });

    it.each([
        ["no Origin header", undefined],
        ["Origin: null", "null"],
        ["the wallet origin", "https://wallet.frak.id"],
        ["an unrelated site", "https://other.example"],
    ])("records nothing for %s", async (_name, origin) => {
        const response = await resolve(origin);

        expect(response.status).toBe(200);
        expect(recordSeen).not.toHaveBeenCalled();
    });

    it("does not write again within the hour", async () => {
        await resolve("https://shop.example");
        await resolve("https://shop.example");

        expect(recordSeen).toHaveBeenCalledTimes(1);
    });

    it("does not retry on the very next call after a failed write", async () => {
        recordSeen.mockRejectedValueOnce(new Error("db down"));

        const first = await resolve("https://shop.example");
        await flush();
        await resolve("https://shop.example");

        expect(first.status).toBe(200);
        expect(recordSeen).toHaveBeenCalledTimes(1);
    });
});
