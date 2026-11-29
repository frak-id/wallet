import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const merchantState = vi.hoisted(() => ({
    status: null as "connected" | "rejected" | null,
    readOnly: false,
    pendingOrders: undefined as number | undefined,
    statusQuery: vi.fn(),
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: { count: number }) =>
            options ? `${key}:${options.count}` : key,
    }),
}));
vi.mock("@/module/merchant/hook/useSubscriptionStatus", () => ({
    useSubscriptionStatus: (params: unknown) => {
        merchantState.statusQuery(params);
        return {
            data:
                merchantState.pendingOrders === undefined
                    ? undefined
                    : { pendingOrders: merchantState.pendingOrders },
        };
    },
}));
vi.mock("@tanstack/react-router", () => ({
    Link: ({ children, to }: { children: ReactNode; to: string }) => (
        <a href={to}>{children}</a>
    ),
}));
vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({
        data: { subscriptionStatus: merchantState.status },
    }),
}));
vi.mock("@/module/merchant/hook/useReadOnlyMerchant", () => ({
    useReadOnlyMerchant: () => merchantState.readOnly,
}));

import { SubscriptionStatusBanner } from "./index";

const MESSAGE = "merchantEdit.subscriptions.banner.message";
const MESSAGE_WITH_ORDERS =
    "merchantEdit.subscriptions.banner.messageWithOrders";
const CTA = "merchantEdit.subscriptions.banner.cta";

describe("SubscriptionStatusBanner", () => {
    beforeEach(() => {
        merchantState.status = null;
        merchantState.readOnly = false;
        merchantState.pendingOrders = undefined;
        merchantState.statusQuery.mockClear();
    });

    it("warns that renewals are not counted and links to the Integration tab", () => {
        merchantState.status = "rejected";
        render(<SubscriptionStatusBanner merchantId="m1" />);

        expect(screen.getByText(MESSAGE)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: CTA })).toHaveAttribute(
            "href",
            "/m/$merchantId/merchant"
        );
    });

    it("says how many orders will be counted once the token works again", () => {
        merchantState.status = "rejected";
        merchantState.pendingOrders = 3;
        render(<SubscriptionStatusBanner merchantId="m1" />);

        expect(
            screen.getByText(`${MESSAGE_WITH_ORDERS}:3`)
        ).toBeInTheDocument();
        expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
    });

    it.each([0, undefined])(
        "keeps the standard message when the count is %s",
        (pendingOrders) => {
            merchantState.status = "rejected";
            merchantState.pendingOrders = pendingOrders;
            render(<SubscriptionStatusBanner merchantId="m1" />);

            expect(screen.getByText(MESSAGE)).toBeInTheDocument();
        }
    );

    it.each(["connected", null] as const)(
        "does not load the order count for a %s subscription provider",
        (status) => {
            merchantState.status = status;
            render(<SubscriptionStatusBanner merchantId="m1" />);

            expect(merchantState.statusQuery).not.toHaveBeenCalled();
        }
    );

    it.each(["connected", null] as const)(
        "renders nothing for a %s subscription provider",
        (status) => {
            merchantState.status = status;
            const { container } = render(
                <SubscriptionStatusBanner merchantId="m1" />
            );

            expect(container).toBeEmptyDOMElement();
        }
    );

    it("keeps the warning but drops the link for a read-only platform admin", () => {
        merchantState.status = "rejected";
        merchantState.readOnly = true;
        render(<SubscriptionStatusBanner merchantId="m1" />);

        expect(screen.getByText(MESSAGE)).toBeInTheDocument();
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });
});
