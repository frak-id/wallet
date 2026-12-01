import { beforeEach, describe, expect, it, vi } from "vitest";
import { MerchantRepository, type MerchantSelect } from "./MerchantRepository";

const { findFirst, returning } = vi.hoisted(() => ({
    findFirst: vi.fn(),
    returning: vi.fn(),
}));

vi.mock("@backend-infrastructure", () => ({
    db: {
        query: { merchantsTable: { findFirst } },
        insert: () => ({ values: () => ({ returning }) }),
    },
}));

const merchant = {
    id: "11111111-1111-1111-1111-111111111111",
    domain: "shop.example",
    productId: "0x01",
} as MerchantSelect;

describe("MerchantRepository", () => {
    beforeEach(() => {
        findFirst.mockReset();
        returning.mockReset();
    });

    it("finds a merchant by domain right after creating it, even when the domain was looked up before", async () => {
        const repository = new MerchantRepository();
        findFirst.mockResolvedValue(undefined);
        expect(await repository.findByDomain(merchant.domain)).toBeNull();
        expect(await repository.findByProductId("0x01")).toBeNull();

        returning.mockResolvedValue([merchant]);
        await repository.create(merchant);
        findFirst.mockResolvedValue(merchant);

        expect(await repository.findByDomain(merchant.domain)).toBe(merchant);
        expect(await repository.findByProductId("0x01")).toBe(merchant);
    });
});
