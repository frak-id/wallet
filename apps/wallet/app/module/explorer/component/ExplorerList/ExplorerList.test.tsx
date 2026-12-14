import type { ExplorerMerchantItem } from "@frak-labs/backend-elysia/orchestration/schemas";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { ExplorerList } from "./index";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, string>) =>
            options ? `${key}:${Object.values(options).join("|")}` : key,
        i18n: { language: "fr" },
    }),
}));

vi.mock("@/module/common/component/AppShell", () => ({
    useAppShellScroll: () => ({ current: null }),
}));

vi.mock("@/module/explorer/component/ExplorerCard", () => ({
    ExplorerCard: ({ merchant }: { merchant: ExplorerMerchantItem }) => (
        <article>{merchant.name}</article>
    ),
}));

const mockMerchants = vi.fn<() => ExplorerMerchantItem[]>();
vi.mock("@/module/explorer/hook/useGetExplorerMerchants", () => ({
    useGetExplorerMerchants: () => ({
        merchants: mockMerchants(),
        isLoading: false,
    }),
}));

const promotion = {
    code: "CHRISTMAS_26",
    name: "Christmas 2026",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    startsAt: "2026-12-01T00:00:00+01:00",
    endsAt: "2026-12-31T23:59:59+01:00",
    regularReward: 18,
} as ExplorerMerchantItem["promotion"];

function merchant(id: string, withPromotion: boolean): ExplorerMerchantItem {
    return {
        id,
        name: `Brand ${id}`,
        domain: `${id}.example`,
        explorerConfig: null,
        activeCampaignCount: 1,
        integration: "native",
        popularity: 0,
        views: 0,
        recent: null,
        expiring: null,
        reward: withPromotion ? 36 : 18,
        ...(withPromotion && { promotion }),
    };
}

describe("ExplorerList", () => {
    test("lists the merchants with no banner above them during a promotion", () => {
        mockMerchants.mockReturnValue([
            merchant("a", true),
            merchant("b", false),
        ]);
        const { container, getAllByText } = render(<ExplorerList />);
        expect(getAllByText(/^Brand /)).toHaveLength(2);
        expect(container.firstElementChild?.tagName).toBe("UL");
        expect(container.textContent).not.toContain("explorer.promotion");
    });
});
