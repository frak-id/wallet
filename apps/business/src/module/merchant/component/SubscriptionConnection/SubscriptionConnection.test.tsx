import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
    status: {
        provider: null,
        lastError: null,
    } as {
        provider: "recharge" | null;
        lastError: { at: string } | null;
        disconnectedAt?: string | null;
        pendingOrders?: number;
        oldestPendingAt?: string | null;
    } | null,
    statusError: false,
    webhookError: false,
    webhook: { setup: true, platform: "shopify" } as
        | { setup: false }
        | { setup: true; platform: string },
    connect: vi.fn(),
    connectReset: vi.fn(),
    connectResult: {
        isPending: false,
        isError: false,
        data: undefined as string | undefined,
    },
    disconnect: vi.fn(),
    disconnectResult: { isPending: false, isError: false },
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, string>) =>
            options ? `${key} ${Object.values(options).join(" | ")}` : key,
        i18n: { language: "fr" },
    }),
}));
vi.mock("@/module/merchant/hook/useSubscriptionStatus", () => ({
    useSubscriptionStatus: () => ({
        data: state.status
            ? {
                  disconnectedAt: null,
                  graceDays: 7,
                  pendingOrders: 0,
                  oldestPendingAt: null,
                  ...state.status,
              }
            : undefined,
        isError: state.statusError,
    }),
}));
vi.mock("@/module/merchant/hook/usePurchaseWebhookStatus", () => ({
    usePurchaseWebhookStatus: () => ({
        data: state.webhookError ? undefined : state.webhook,
        isError: state.webhookError,
    }),
}));
vi.mock("@/module/merchant/hook/useSubscriptionConnection", async () => ({
    ...(await vi.importActual<
        typeof import("@/module/merchant/hook/useSubscriptionConnection")
    >("@/module/merchant/hook/useSubscriptionConnection")),
    useConnectSubscription: () => ({
        mutate: state.connect,
        reset: state.connectReset,
        ...state.connectResult,
    }),
    useDisconnectSubscription: () => ({
        mutate: state.disconnect,
        reset: vi.fn(),
        ...state.disconnectResult,
    }),
}));

import en from "@/i18n/locales/en/translation.json";
import fr from "@/i18n/locales/fr/translation.json";
import { SubscriptionConnection } from "./index";

const K = "merchantEdit.subscriptions";

function renderCard(isReadOnly = false) {
    return render(
        <SubscriptionConnection merchantId="m1" isReadOnly={isReadOnly} />
    );
}

describe("SubscriptionConnection", () => {
    beforeEach(() => {
        state.status = { provider: null, lastError: null };
        state.statusError = false;
        state.connectReset.mockClear();
        state.webhookError = false;
        state.webhook = { setup: true, platform: "shopify" };
        state.connect.mockReset();
        state.disconnect.mockReset();
        state.connectResult = {
            isPending: false,
            isError: false,
            data: undefined,
        };
        state.disconnectResult = { isPending: false, isError: false };
    });

    describe("status", () => {
        it("shows a Shopify merchant without a provider as not connected, with the form", () => {
            renderCard();

            expect(screen.getByText(`${K}.notConnected`)).toBeInTheDocument();
            expect(screen.getByLabelText(`${K}.tokenLabel`)).toHaveAttribute(
                "type",
                "password"
            );
            expect(
                screen.getByRole("button", { name: `${K}.actions.connect` })
            ).toBeInTheDocument();
        });

        it("shows a healthy connection with a replace form and a disconnect button", () => {
            state.status = { provider: "recharge", lastError: null };
            renderCard();

            expect(screen.getByText(`${K}.connected`)).toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: `${K}.actions.replace` })
            ).toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: `${K}.actions.disconnect` })
            ).toBeInTheDocument();
        });

        it("flags a rejected token with the renewals warning and a reconnect form", () => {
            state.status = {
                provider: "recharge",
                lastError: { at: "2026-11-20T10:00:00.000Z" },
            };
            renderCard();

            expect(screen.getByText(`${K}.rejected`)).toBeInTheDocument();
            expect(
                screen.getByText("merchantEdit.subscriptionRejected")
            ).toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: `${K}.actions.reconnect` })
            ).toBeInTheDocument();
        });

        it("shows the orders waiting on a rejected token", () => {
            state.status = {
                provider: "recharge",
                lastError: { at: "2026-11-20T10:00:00.000Z" },
                pendingOrders: 4,
            };
            renderCard();

            expect(screen.getByText(`${K}.pendingOrders`)).toBeInTheDocument();
            expect(screen.getByText("4")).toBeInTheDocument();
        });

        it("shows no waiting orders when a rejected token has none", () => {
            state.status = {
                provider: "recharge",
                lastError: { at: "2026-11-20T10:00:00.000Z" },
                pendingOrders: 0,
            };
            renderCard();

            expect(
                screen.queryByText(`${K}.pendingOrders`)
            ).not.toBeInTheDocument();
        });

        it("shows not connected as a badge, like the other states", () => {
            renderCard();

            expect(screen.getByText(`${K}.notConnected`)).not.toBe(
                screen.getByText(`${K}.status`).nextElementSibling
            );
        });

        it("formats the rejection date with the interface language", () => {
            const at = "2026-11-20T10:00:00.000Z";
            state.status = { provider: "recharge", lastError: { at } };
            renderCard();

            expect(
                screen.getByText(new Date(at).toLocaleString("fr"))
            ).toBeInTheDocument();
        });

        it("tells the merchant when the status could not be loaded", () => {
            state.status = null;
            state.statusError = true;
            renderCard();

            expect(screen.getByText(`${K}.loadFailed`)).toBeInTheDocument();
        });

        it("tells the merchant when the purchase tracker status could not be loaded, instead of asking to set it up", () => {
            state.webhookError = true;
            renderCard();

            expect(screen.getByRole("alert")).toHaveTextContent(
                `${K}.loadFailed`
            );
            expect(
                screen.queryByText(`${K}.needsWebhook`)
            ).not.toBeInTheDocument();
            expect(
                screen.queryByLabelText(`${K}.tokenLabel`)
            ).not.toBeInTheDocument();
        });
    });

    describe("after a disconnect", () => {
        const DAY_MS = 24 * 60 * 60 * 1000;
        const disconnectedDaysAgo = (days: number) =>
            new Date(Date.now() - days * DAY_MS);

        it("says until when reconnecting still counts the orders received meanwhile", () => {
            const disconnectedOn = disconnectedDaysAgo(1);
            state.status = {
                provider: null,
                lastError: null,
                disconnectedAt: disconnectedOn.toISOString(),
            };
            renderCard();

            const deadline = new Date(disconnectedOn.getTime() + 7 * DAY_MS);
            expect(
                screen.getByText(
                    `${K}.disconnectedNotice ${disconnectedOn.toLocaleString("fr")} | ${deadline.toLocaleString("fr")}`
                )
            ).toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: `${K}.actions.reconnect` })
            ).toBeInTheDocument();
        });

        it("shows the orders waiting for a reconnection", () => {
            state.status = {
                provider: null,
                lastError: null,
                disconnectedAt: disconnectedDaysAgo(2).toISOString(),
                pendingOrders: 2,
                oldestPendingAt: disconnectedDaysAgo(1).toISOString(),
            };
            renderCard();

            expect(screen.getByText(`${K}.pendingOrders`)).toBeInTheDocument();
        });

        it("keeps showing the orders received late in the window until the oldest one can no longer be counted", () => {
            state.status = {
                provider: null,
                lastError: null,
                disconnectedAt: disconnectedDaysAgo(8).toISOString(),
                pendingOrders: 2,
                oldestPendingAt: disconnectedDaysAgo(2).toISOString(),
            };
            renderCard();

            expect(screen.getByText(`${K}.pendingOrders`)).toBeInTheDocument();
            expect(
                screen.queryByText(new RegExp(`${K}.disconnectedNotice`))
            ).not.toBeInTheDocument();
        });

        it("stays silent once the window has passed", () => {
            state.status = {
                provider: null,
                lastError: null,
                disconnectedAt: disconnectedDaysAgo(8).toISOString(),
                pendingOrders: 2,
                oldestPendingAt: disconnectedDaysAgo(8).toISOString(),
            };
            renderCard();

            expect(
                screen.queryByText(new RegExp(`${K}.disconnectedNotice`))
            ).not.toBeInTheDocument();
            expect(
                screen.queryByText(`${K}.pendingOrders`)
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole("button", { name: `${K}.actions.connect` })
            ).toBeInTheDocument();
        });

        it("does not mark a connected merchant as disconnected", () => {
            state.status = { provider: "recharge", lastError: null };
            renderCard();

            expect(
                screen.queryByText(new RegExp(`${K}.disconnectedNotice`))
            ).not.toBeInTheDocument();
        });
    });

    describe("platform support", () => {
        it("explains that only Shopify stores can connect, without a form", () => {
            state.webhook = { setup: true, platform: "woocommerce" };
            renderCard();

            expect(
                screen.getByText(`${K}.unsupportedPlatform`)
            ).toBeInTheDocument();
            expect(
                screen.queryByLabelText(`${K}.tokenLabel`)
            ).not.toBeInTheDocument();
        });

        it("asks for the purchase tracker first when no webhook is registered", () => {
            state.webhook = { setup: false };
            renderCard();

            expect(screen.getByText(`${K}.needsWebhook`)).toBeInTheDocument();
            expect(
                screen.queryByLabelText(`${K}.tokenLabel`)
            ).not.toBeInTheDocument();
        });
    });

    describe("connecting", () => {
        it("keeps the submit disabled until the token has a valid length", () => {
            renderCard();
            const submit = screen.getByRole("button", {
                name: `${K}.actions.connect`,
            });

            expect(submit).toBeDisabled();

            fireEvent.change(screen.getByLabelText(`${K}.tokenLabel`), {
                target: { value: "rch-token-123" },
            });

            expect(submit).toBeEnabled();
        });

        it("submits the typed token", () => {
            renderCard();
            fireEvent.change(screen.getByLabelText(`${K}.tokenLabel`), {
                target: { value: "rch-token-123" },
            });
            fireEvent.click(
                screen.getByRole("button", { name: `${K}.actions.connect` })
            );

            expect(state.connect).toHaveBeenCalledWith(
                "rch-token-123",
                expect.any(Object)
            );
        });

        it.each([
            ["invalid_token", "invalidToken"],
            ["webhook_missing", "webhookMissing"],
            ["unavailable", "unavailable"],
            ["failed", "failed"],
        ])("maps a %s outcome to its message", (outcome, key) => {
            state.connectResult = {
                isPending: false,
                isError: false,
                data: outcome,
            };
            renderCard();

            expect(screen.getByRole("alert")).toHaveTextContent(
                `${K}.errors.${key}`
            );
        });

        it("clears the previous connection error when the token changes", () => {
            renderCard();
            fireEvent.change(screen.getByLabelText(`${K}.tokenLabel`), {
                target: { value: "rch-token-456" },
            });

            expect(state.connectReset).toHaveBeenCalledOnce();
        });

        it("reports a failed request as a generic connection failure", () => {
            state.connectResult = {
                isPending: false,
                isError: true,
                data: undefined,
            };
            renderCard();

            expect(screen.getByRole("alert")).toHaveTextContent(
                `${K}.errors.failed`
            );
        });
    });

    describe("disconnecting", () => {
        beforeEach(() => {
            state.status = { provider: "recharge", lastError: null };
        });

        it("asks for confirmation before disconnecting", () => {
            renderCard();
            fireEvent.click(
                screen.getByRole("button", { name: `${K}.actions.disconnect` })
            );

            expect(state.disconnect).not.toHaveBeenCalled();
            expect(
                screen.getByText(`${K}.disconnectDialog.description`)
            ).toBeInTheDocument();
        });

        it("disconnects once the dialog is confirmed", () => {
            renderCard();
            fireEvent.click(
                screen.getByRole("button", { name: `${K}.actions.disconnect` })
            );
            fireEvent.click(
                within(screen.getByRole("alertdialog")).getByRole("button", {
                    name: `${K}.actions.disconnect`,
                })
            );

            expect(state.disconnect).toHaveBeenCalledTimes(1);
        });
    });

    describe("read-only", () => {
        it("shows the status but no form and no disconnect", () => {
            state.status = { provider: "recharge", lastError: null };
            renderCard(true);

            expect(screen.getByText(`${K}.connected`)).toBeInTheDocument();
            expect(
                screen.queryByLabelText(`${K}.tokenLabel`)
            ).not.toBeInTheDocument();
            expect(
                screen.queryByRole("button", {
                    name: `${K}.actions.disconnect`,
                })
            ).not.toBeInTheDocument();
        });
    });
});

describe("subscription recovery copy", () => {
    it.each([
        ["en", en],
        ["fr", fr],
    ])("tells the %s merchant about the 7 day window", (_locale, locale) => {
        const { merchantEdit } = locale;

        expect(merchantEdit.subscriptions.disconnectDialog.description).toMatch(
            /\b7\b/
        );
        expect(merchantEdit.subscriptions.banner.message).toMatch(/\b7\b/);
        expect(merchantEdit.subscriptionRejected).toMatch(/\b7\b/);
    });
});

describe("subscription outage copy", () => {
    it.each([
        ["en", en],
        ["fr", fr],
    ])(
        "words the %s pending-orders banner for one and several orders",
        (_locale, locale) => {
            const { banner } = locale.merchantEdit.subscriptions;

            for (const message of [
                banner.messageWithOrders_one,
                banner.messageWithOrders_other,
            ]) {
                expect(message).toContain("{{count}}");
                expect(message).toMatch(/\b7\b/);
            }
            expect(banner.messageWithOrders_one).not.toBe(
                banner.messageWithOrders_other
            );
        }
    );

    it.each([
        ["en", en],
        ["fr", fr],
    ])(
        "gives the %s merchant both dates of the reconnection window",
        (_locale, locale) => {
            const { disconnectedNotice } = locale.merchantEdit.subscriptions;

            expect(disconnectedNotice).toContain("{{disconnectedOn}}");
            expect(disconnectedNotice).toContain("{{deadline}}");
        }
    );

    it("keeps the French copy in the business register with a typographic apostrophe", () => {
        const { banner, disconnectedNotice } = fr.merchantEdit.subscriptions;

        expect(banner.messageWithOrders_one).toContain("votre jeton");
        expect(banner.messageWithOrders_other).toContain("d’abonnement");
        expect(disconnectedNotice).toContain("reconnectez");
        expect(disconnectedNotice).not.toContain("'");
        expect(banner.messageWithOrders_other).not.toContain("'");
    });
});
