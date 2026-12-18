import type { SdkActivityView } from "@frak-labs/backend-elysia/orchestration/schemas";
import {
    QueryClient,
    QueryClientProvider,
    useMutation,
} from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";

vi.mock("react-i18next", () => {
    const translation = {
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    };
    return { useTranslation: () => translation };
});

const hiddenCalls: Record<string, Mock<(hidden: boolean) => unknown>> = {};
const failures: Record<string, unknown> = {};

let merchants: SdkActivityView[];

vi.mock("../api", () => ({
    sdkActivityQueryOptions: () => ({
        queryKey: ["sdk-activity"],
        queryFn: async () => ({ silenceThresholdDays: 4, merchants }),
    }),
    useSetExplorerHidden: (merchantId: string) => {
        const request =
            hiddenCalls[merchantId] ?? vi.fn<(hidden: boolean) => unknown>();
        hiddenCalls[merchantId] = request;
        const mutation = useMutation({
            mutationFn: async (hidden: boolean) => request(hidden),
        });
        return { ...mutation, error: failures[merchantId] ?? mutation.error };
    },
}));

import { SdkActivitySection } from "./SdkActivitySection";

const day = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * day);

function view(overrides: Partial<SdkActivityView>): SdkActivityView {
    return {
        merchantId: "m",
        name: "Brand",
        domain: "brand.example",
        explorerEnabled: true,
        explorerHidden: false,
        hasActiveCampaign: true,
        status: { kind: "active", lastSeenAt: ago(1) },
        lastSeenAt: ago(1),
        watchStartedAt: ago(30),
        pageCheck: null,
        silenceAlertedAt: null,
        ...overrides,
    };
}

const active = view({
    merchantId: "active",
    name: "Active Brand",
    domain: "active.example",
});
const pending = view({
    merchantId: "pending",
    name: "Pending Brand",
    domain: "pending.example",
    status: { kind: "pending", watchStartedAt: ago(2) },
    lastSeenAt: null,
    watchStartedAt: ago(2),
});
const silent = view({
    merchantId: "silent",
    name: "Silent Brand",
    domain: "silent.example",
    status: { kind: "silent", since: ago(9), lastSeenAt: ago(9) },
    lastSeenAt: ago(9),
    pageCheck: { result: "missing", checkedAt: ago(1) },
    silenceAlertedAt: ago(5),
});
const hiddenSilent = view({
    merchantId: "hidden",
    name: "Hidden Brand",
    domain: "hidden.example",
    explorerHidden: true,
    status: { kind: "silent", since: ago(6), lastSeenAt: null },
    lastSeenAt: null,
    watchStartedAt: ago(6),
});

function replaceMerchant(
    client: QueryClient,
    merchantId: string,
    overrides: Partial<SdkActivityView>
) {
    client.setQueryData(["sdk-activity"], {
        silenceThresholdDays: 4,
        merchants: merchants.map((merchant) =>
            merchant.merchantId === merchantId
                ? { ...merchant, ...overrides }
                : merchant
        ),
    });
}

async function renderSection() {
    const client = new QueryClient();
    render(
        <QueryClientProvider client={client}>
            <Suspense fallback={null}>
                <SdkActivitySection />
            </Suspense>
        </QueryClientProvider>
    );
    await screen.findByText(/internal.sdkActivity.description/);
    return client;
}

function rowOf(name: string) {
    const row = screen.getByText(name).closest("tr");
    if (!row) throw new Error(`row of ${name} not found`);
    return row;
}

beforeEach(() => {
    merchants = [active, pending, silent, hiddenSilent];
    for (const key of Object.keys(hiddenCalls)) delete hiddenCalls[key];
    for (const key of Object.keys(failures)) delete failures[key];
});

describe("SdkActivitySection list", () => {
    it("lists silent brands first, then pending, then active", async () => {
        await renderSection();

        const names = screen
            .getAllByRole("row")
            .slice(1)
            .map((row) => within(row).getAllByRole("cell")[0]?.textContent);
        expect(names).toEqual([
            expect.stringContaining("Silent Brand"),
            expect.stringContaining("Hidden Brand"),
            expect.stringContaining("Pending Brand"),
            expect.stringContaining("Active Brand"),
        ]);
    });

    it("puts a silent brand with an active campaign above a quieter one without", async () => {
        merchants = [
            view({
                merchantId: "quiet-no-campaign",
                name: "Quiet Brand",
                hasActiveCampaign: false,
                status: { kind: "silent", since: ago(40), lastSeenAt: ago(40) },
                lastSeenAt: ago(40),
            }),
            view({
                merchantId: "recent-live",
                name: "Live Brand",
                status: { kind: "silent", since: ago(5), lastSeenAt: ago(5) },
                lastSeenAt: ago(5),
            }),
        ];
        await renderSection();

        const rows = screen.getAllByRole("row").slice(1);
        expect(rows[0]).toHaveTextContent("Live Brand");
        expect(rows[1]).toHaveTextContent("Quiet Brand");
    });

    it("puts the brand that has been quiet the longest first among the silent ones", async () => {
        await renderSection();

        const rows = screen.getAllByRole("row").slice(1);
        expect(rows[0]).toHaveTextContent("Silent Brand");
        expect(rows[1]).toHaveTextContent("Hidden Brand");
    });

    it("tells a brand without an active campaign apart from one not yet alerted", async () => {
        merchants = [
            view({
                merchantId: "no-campaign",
                name: "No Campaign Brand",
                hasActiveCampaign: false,
            }),
            view({
                merchantId: "waiting",
                name: "Waiting Brand",
                hasActiveCampaign: true,
            }),
        ];
        await renderSection();

        expect(rowOf("No Campaign Brand")).toHaveTextContent(
            "internal.sdkActivity.noActiveCampaign"
        );
        expect(rowOf("Waiting Brand")).not.toHaveTextContent(
            "internal.sdkActivity.noActiveCampaign"
        );
    });

    it("prints the alert date even when the brand has no active campaign any more", async () => {
        merchants = [
            view({
                merchantId: "alerted",
                name: "Alerted Brand",
                hasActiveCampaign: false,
                silenceAlertedAt: ago(3),
            }),
        ];
        await renderSection();

        expect(rowOf("Alerted Brand")).not.toHaveTextContent(
            "internal.sdkActivity.noActiveCampaign"
        );
    });

    it("reads Hidden by Frak, Listed, Not listed or Off in the explorer column", async () => {
        merchants = [
            view({ merchantId: "h", name: "Hidden One", explorerHidden: true }),
            view({ merchantId: "l", name: "Listed One" }),
            view({
                merchantId: "n",
                name: "Unlisted One",
                hasActiveCampaign: false,
            }),
            view({
                merchantId: "o",
                name: "Off One",
                explorerEnabled: false,
                hasActiveCampaign: false,
            }),
        ];
        await renderSection();

        expect(rowOf("Hidden One")).toHaveTextContent(
            "internal.sdkActivity.explorer.hidden"
        );
        expect(rowOf("Listed One")).toHaveTextContent(
            "internal.sdkActivity.explorer.listed"
        );
        expect(rowOf("Unlisted One")).toHaveTextContent(
            "internal.sdkActivity.explorer.notListed"
        );
        expect(rowOf("Off One")).toHaveTextContent(
            "internal.sdkActivity.explorer.off"
        );
    });

    it("reads Off for a brand that is not listed in the explorer even with an active campaign", async () => {
        merchants = [
            view({ merchantId: "o", name: "Off One", explorerEnabled: false }),
        ];
        await renderSection();

        expect(rowOf("Off One")).toHaveTextContent(
            "internal.sdkActivity.explorer.off"
        );
    });

    it("takes the silence threshold in the description from the response", async () => {
        await renderSection();

        expect(
            screen.getByText(/internal.sdkActivity.description/)
        ).toHaveTextContent('{"days":4}');
    });

    it("shows the homepage check, the alert date and the explorer state", async () => {
        await renderSection();

        const row = rowOf("Silent Brand");
        expect(row).toHaveTextContent("internal.sdkActivity.status.silent");
        expect(row).toHaveTextContent("internal.sdkActivity.pageCheck.missing");
        expect(row).toHaveTextContent("internal.sdkActivity.explorer.listed");
        expect(rowOf("Hidden Brand")).toHaveTextContent(
            "internal.sdkActivity.explorer.hidden"
        );
        expect(rowOf("Pending Brand")).toHaveTextContent(
            "internal.sdkActivity.never"
        );
    });
});

describe("SdkActivitySection actions", () => {
    it("asks before hiding a brand, then calls the mutation with hidden: true", async () => {
        await renderSection();

        fireEvent.click(
            within(rowOf("Silent Brand")).getByRole("button", {
                name: "internal.sdkActivity.actions.hide",
            })
        );
        expect(hiddenCalls.silent).not.toHaveBeenCalled();

        fireEvent.click(
            await screen.findByRole("button", {
                name: "internal.sdkActivity.hide.confirm",
            })
        );
        await vi.waitFor(() =>
            expect(hiddenCalls.silent).toHaveBeenCalledTimes(1)
        );
        expect(hiddenCalls.silent.mock.calls[0][0]).toBe(true);
    });

    it("keeps the open hide dialog on its brand when a refetch reorders the table", async () => {
        const client = await renderSection();

        fireEvent.click(
            within(rowOf("Silent Brand")).getByRole("button", {
                name: "internal.sdkActivity.actions.hide",
            })
        );
        await screen.findByRole("button", {
            name: "internal.sdkActivity.hide.confirm",
        });

        const quieter = view({
            merchantId: "quieter",
            name: "Quieter Brand",
            status: { kind: "silent", since: ago(20), lastSeenAt: ago(20) },
            lastSeenAt: ago(20),
        });
        client.setQueryData(["sdk-activity"], {
            silenceThresholdDays: 4,
            merchants: [quieter, ...merchants],
        });
        await vi.waitFor(() =>
            expect(
                screen.getAllByRole("row", { hidden: true })[1]
            ).toHaveTextContent("Quieter Brand")
        );

        expect(screen.getByRole("alertdialog")).toHaveAccessibleName(
            expect.stringContaining("Silent Brand")
        );
        fireEvent.click(
            screen.getByRole("button", {
                name: "internal.sdkActivity.hide.confirm",
            })
        );

        await vi.waitFor(() =>
            expect(hiddenCalls.silent).toHaveBeenCalledTimes(1)
        );
        expect(hiddenCalls.quieter).not.toHaveBeenCalled();
    });

    it("shows a failed hide in the dialog only", async () => {
        failures.silent = new Error("boom");
        await renderSection();
        expect(screen.queryByRole("alert")).toBeNull();

        fireEvent.click(
            within(rowOf("Silent Brand")).getByRole("button", {
                name: "internal.sdkActivity.actions.hide",
            })
        );
        await screen.findByRole("alert");

        expect(screen.getAllByRole("alert")).toHaveLength(1);
        expect(within(rowOf("Silent Brand")).queryByRole("alert")).toBeNull();
    });

    it("shows a failed show in the row", async () => {
        failures.hidden = new Error("boom");
        await renderSection();

        expect(
            within(rowOf("Hidden Brand")).getByRole("alert")
        ).toBeInTheDocument();
    });

    it("shows a hidden brand again directly, with hidden: false", async () => {
        await renderSection();

        fireEvent.click(
            within(rowOf("Hidden Brand")).getByRole("button", {
                name: "internal.sdkActivity.actions.show",
            })
        );
        await vi.waitFor(() =>
            expect(hiddenCalls.hidden).toHaveBeenLastCalledWith(false)
        );
    });

    it("returns focus to the row's action button after a confirmed hide", async () => {
        let client: QueryClient;
        hiddenCalls.silent = vi.fn(() => {
            replaceMerchant(client, "silent", { explorerHidden: true });
        });
        client = await renderSection();
        const hide = within(rowOf("Silent Brand")).getByRole("button", {
            name: "internal.sdkActivity.actions.hide",
        });
        hide.focus();
        fireEvent.click(hide);

        fireEvent.click(
            await screen.findByRole("button", {
                name: "internal.sdkActivity.hide.confirm",
            })
        );

        await vi.waitFor(() =>
            expect(document.activeElement).toBe(
                within(rowOf("Silent Brand")).getByRole("button", {
                    name: "internal.sdkActivity.actions.show",
                })
            )
        );
    });

    it("keeps focus on the row's action button after a show", async () => {
        let finish: () => void = () => {};
        hiddenCalls.hidden = vi.fn(
            () => new Promise<void>((resolve) => (finish = resolve))
        );
        const client = await renderSection();
        const show = within(rowOf("Hidden Brand")).getByRole("button", {
            name: "internal.sdkActivity.actions.show",
        });
        show.focus();
        fireEvent.click(show);
        await vi.waitFor(() => expect(show).toBeDisabled());

        replaceMerchant(client, "hidden", { explorerHidden: false });
        finish();

        const hide = await within(rowOf("Hidden Brand")).findByRole("button", {
            name: "internal.sdkActivity.actions.hide",
        });
        await vi.waitFor(() => expect(hide).toHaveFocus());
    });
});
