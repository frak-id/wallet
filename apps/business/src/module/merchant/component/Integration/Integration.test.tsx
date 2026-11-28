import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const merchantState = vi.hoisted(() => ({
    status: null as "connected" | "rejected" | null,
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({
        data: {
            allowedDomains: [],
            allowedPackageIds: [],
            subscriptionStatus: merchantState.status,
        },
    }),
}));
vi.mock("@/module/merchant/hook/useReadOnlyMerchant", () => ({
    useReadOnlyMerchant: () => true,
}));
vi.mock("@/module/merchant/hook/usePurchaseWebhookStatus", () => ({
    usePurchaseWebhookStatus: () => ({ data: undefined, isLoading: true }),
}));
vi.mock("@/module/merchant/component/EditPageLayout", () => ({
    EditPageLayout: ({ children }: { children: ReactNode }) => (
        <div>{children}</div>
    ),
}));
vi.mock("./NewsletterShareLink", () => ({ NewsletterShareLink: () => null }));
vi.mock("../PurchaseTrackerSheet", () => ({
    PurchaseTrackerSheet: () => null,
}));

import { MerchantIntegration } from "./index";

const REJECTED = "merchantEdit.subscriptionRejected";

describe("MerchantIntegration subscription connection", () => {
    it("warns that renewals are not counted when the token is rejected", () => {
        merchantState.status = "rejected";
        render(<MerchantIntegration merchantId="m1" />);

        expect(screen.getByRole("status")).toHaveTextContent(REJECTED);
    });

    it("shows no warning for a connected provider", () => {
        merchantState.status = "connected";
        render(<MerchantIntegration merchantId="m1" />);

        expect(screen.queryByText(REJECTED)).not.toBeInTheDocument();
    });
});
