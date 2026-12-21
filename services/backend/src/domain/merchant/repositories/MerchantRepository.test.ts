import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MerchantRepository, type MerchantSelect } from "./MerchantRepository";

const { findFirst, limit, returning, set } = vi.hoisted(() => ({
    findFirst: vi.fn(),
    limit: vi.fn(),
    returning: vi.fn(),
    set: vi.fn(),
}));

vi.mock("@backend-infrastructure", () => ({
    db: {
        query: { merchantsTable: { findFirst } },
        select: () => ({ from: () => ({ where: () => ({ limit }) }) }),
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
        limit.mockReset();
        returning.mockReset();
        set.mockReset();
    });

    it("reads a merchant past its cached row and refreshes the cache", async () => {
        const repository = new MerchantRepository();
        const hidden = { ...merchant, explorerHiddenAt: new Date() };
        findFirst.mockResolvedValueOnce(merchant).mockResolvedValueOnce(hidden);

        expect(await repository.findById(merchant.id)).toBe(merchant);
        expect(await repository.findByIdFresh(merchant.id)).toBe(hidden);
        expect(await repository.findById(merchant.id)).toBe(hidden);
        expect(findFirst).toHaveBeenCalledTimes(2);
    });

    describe("isExplorerListed", () => {
        let clock = 1_000_000;
        const flush = () => new Promise((resolve) => setTimeout(resolve, 5));
        beforeEach(() => {
            vi.spyOn(performance, "now").mockImplementation(() => clock);
        });
        afterEach(() => {
            vi.restoreAllMocks();
        });

        it("answers from one cached read for 30 s", async () => {
            const repository = new MerchantRepository();
            limit.mockResolvedValue([{ id: merchant.id }]);

            expect(await repository.isExplorerListed(merchant.id)).toBe(true);
            limit.mockResolvedValue([]);
            clock += 29 * 1000;
            await flush();
            expect(await repository.isExplorerListed(merchant.id)).toBe(true);
            expect(limit).toHaveBeenCalledTimes(1);
        });

        it("sees a hide written on another pod once 30 s have passed", async () => {
            const repository = new MerchantRepository();
            limit.mockResolvedValue([{ id: merchant.id }]);
            expect(await repository.isExplorerListed(merchant.id)).toBe(true);

            limit.mockResolvedValue([]);
            clock += 31 * 1000;
            await flush();

            expect(await repository.isExplorerListed(merchant.id)).toBe(false);
        });

        it("sees a hide written on this pod at once", async () => {
            const repository = new MerchantRepository();
            limit.mockResolvedValue([{ id: merchant.id }]);
            expect(await repository.isExplorerListed(merchant.id)).toBe(true);

            returning.mockResolvedValue([merchant]);
            await repository.setExplorerHidden(merchant.id, true);
            limit.mockResolvedValue([]);

            expect(await repository.isExplorerListed(merchant.id)).toBe(false);
        });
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
