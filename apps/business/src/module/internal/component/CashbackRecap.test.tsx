import type { CashbackBrand } from "@frak-labs/backend-elysia/orchestration/schemas";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, string>) =>
            options ? `${key} ${Object.values(options).join(" ")}` : key,
        i18n: { language: "en" },
    }),
}));

const brands: CashbackBrand[] = [
    {
        merchantId: "m1",
        name: "Shop One",
        domain: "one.shop",
        users: 4,
        welcomeBonusCount: 3,
        welcomeBonusEur: 8,
        refereeCount: 1,
        refereeEur: 1,
        pendingEur: 3,
        lastRewardAt: new Date("2026-12-01T10:00:00Z"),
    },
];
vi.mock("../api", () => ({
    cashbackRecapQueryOptions: () => ({
        queryKey: ["cashback"],
        queryFn: async () => brands,
    }),
}));

import { CashbackRecap } from "./CashbackRecap";

describe("CashbackRecap", () => {
    it("lists each brand and sums the totals", async () => {
        render(
            <QueryClientProvider client={new QueryClient()}>
                <Suspense fallback={null}>
                    <CashbackRecap />
                </Suspense>
            </QueryClientProvider>
        );
        expect(await screen.findByText("Shop One")).toBeInTheDocument();
        expect(
            screen.getByText("internal.cashback.table.kindValue 3 €8.00")
        ).toBeInTheDocument();
        expect(screen.getAllByText("€9.00")).toHaveLength(2);
    });
});
