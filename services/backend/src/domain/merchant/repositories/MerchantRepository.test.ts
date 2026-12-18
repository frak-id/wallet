import { beforeEach, describe, expect, it, vi } from "vitest";
import { MerchantRepository, type MerchantSelect } from "./MerchantRepository";

const { findFirst, returning, set } = vi.hoisted(() => ({
    findFirst: vi.fn(),
    returning: vi.fn(),
    set: vi.fn(),
}));

vi.mock("@backend-infrastructure", () => ({
    db: {
        query: { merchantsTable: { findFirst } },
        insert: () => ({ values: () => ({ returning }) }),
        update: () => ({
            set: (values: unknown) => {
                set(values);
                return { where: () => ({ returning }) };
            },
        }),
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
        set.mockReset();
    });

    describe("explorer_hidden_at", () => {
        beforeEach(() => returning.mockResolvedValue([merchant]));

        it.each([
            ["a listing request", { enabled: true }],
            ["a listing withdrawal", { enabled: false }],
            [
                "a config save",
                { config: { heroImageUrl: "https://cdn.example.com/a.jpg" } },
            ],
        ])("is never written by %s from the merchant", async (_case, patch) => {
            await new MerchantRepository().updateExplorer(merchant.id, patch);

            expect(set).toHaveBeenCalledTimes(1);
            expect(set.mock.calls[0]?.[0]).not.toHaveProperty(
                "explorerHiddenAt"
            );
        });

        it("is the only thing an admin hide writes besides updated_at", async () => {
            await new MerchantRepository().setExplorerHidden(
                merchant.id,
                false
            );

            expect(set).toHaveBeenCalledWith({
                explorerHiddenAt: null,
                updatedAt: expect.any(Date),
            });
        });

        it("answers null for a merchant that does not exist", async () => {
            returning.mockResolvedValue([]);

            expect(
                await new MerchantRepository().setExplorerHidden(
                    "unknown",
                    true
                )
            ).toBeNull();
        });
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
