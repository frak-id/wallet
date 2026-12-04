import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({
        data: {
            allowedDomains: [],
            allowedPackageIds: [],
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
vi.mock("../SubscriptionConnection", () => ({
    SubscriptionConnection: ({ isReadOnly }: { isReadOnly: boolean }) => (
        <p>{`subscription-connection:${isReadOnly}`}</p>
    ),
}));

import { MerchantIntegration } from "./index";

describe("MerchantIntegration subscription connection", () => {
    it("renders the Recharge section with the read-only flag", () => {
        render(<MerchantIntegration merchantId="m1" />);

        expect(
            screen.getByText("subscription-connection:true")
        ).toBeInTheDocument();
    });

    it("leaves the rejected-token notice to the subscription section", () => {
        render(<MerchantIntegration merchantId="m1" />);

        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
});
