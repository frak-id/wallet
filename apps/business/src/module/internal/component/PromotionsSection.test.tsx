import type {
    PromotionAdmin,
    PromotionMerchantOption,
} from "@frak-labs/backend-elysia/orchestration/schemas";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    }),
}));

const mutation = () => ({ mutate: vi.fn(), isPending: false, error: null });
const create = mutation();
const update = mutation();
const setEnabled = mutation();

let promotions: PromotionAdmin[];
const brands: PromotionMerchantOption[] = [
    { id: "m1", name: "Brand A", domain: "a.example", explorer: true },
    { id: "m2", name: "Brand B", domain: "b.example", explorer: false },
];

vi.mock("../api", () => ({
    promotionsQueryOptions: () => ({
        queryKey: ["promotions"],
        queryFn: async () => promotions,
    }),
    promotionMerchantsQueryOptions: () => ({
        queryKey: ["promotion-merchants"],
        queryFn: async () => brands,
    }),
    useCreatePromotion: () => create,
    useUpdatePromotion: () => update,
    useSetPromotionEnabled: () => setEnabled,
}));

import { PromotionsSection } from "./PromotionsSection";

const spend = { rewards: 42, owed: 11.11, paid: 22.22, voided: 0 };

const christmas: PromotionAdmin = {
    id: "p1",
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    merchants: null,
    startsAt: new Date("2026-12-10T00:00:00Z"),
    endsAt: new Date("2026-12-24T00:00:00Z"),
    budget: 1000,
    budgetUsed: 250,
    status: "live",
    disabledAt: null,
    createdBy: null,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    spend,
};

const blackFriday: PromotionAdmin = {
    ...christmas,
    id: "p2",
    code: "BLACK_FRIDAY",
    name: "Black Friday",
    multiplier: 3,
    recipients: ["referrer"],
    merchants: [{ id: "m1", name: "Brand A", domain: "a.example" }],
    budget: 500,
    budgetUsed: 500,
    status: "disabled",
    disabledAt: new Date("2026-12-02T00:00:00Z"),
};

async function renderSection() {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Suspense fallback={null}>
                <PromotionsSection />
            </Suspense>
        </QueryClientProvider>
    );
    await screen.findByText("internal.promotions.list.title");
}

const label = (key: string) => screen.getByLabelText(new RegExp(key));
const fill = (key: string, value: string) =>
    fireEvent.change(label(key), { target: { value } });

async function openCreateForm() {
    fireEvent.click(
        screen.getByRole("button", { name: "internal.promotions.list.create" })
    );
    await screen.findByText(/internal.promotions.form.createTitle/);
}

function submitForm() {
    const form = screen
        .getByRole("button", {
            name: "internal.promotions.form.create",
        })
        .closest("form");
    if (!form) throw new Error("form not found");
    fireEvent.submit(form);
}

beforeEach(() => {
    promotions = [christmas, blackFriday];
    for (const m of [create, update, setEnabled]) m.mutate.mockClear();
});

describe("PromotionsSection list", () => {
    it("shows each promotion with its multiplier, scope and status", async () => {
        await renderSection();
        expect(screen.getByText("CHRISTMAS_26")).toBeInTheDocument();
        expect(screen.getByText("×2")).toBeInTheDocument();
        expect(screen.getByText("×3")).toBeInTheDocument();
        expect(
            screen.getByText("internal.promotions.scope.all")
        ).toBeInTheDocument();
        expect(screen.getByText("Brand A")).toBeInTheDocument();
        expect(
            screen.getByText("internal.promotions.status.live")
        ).toBeInTheDocument();
        expect(
            screen.getByText("internal.promotions.status.disabled")
        ).toBeInTheDocument();
    });

    it("shows the budget used, the spend and the rewards count in euros", async () => {
        await renderSection();
        expect(screen.getByText(/€250\.00.*€1,000\.00/)).toBeInTheDocument();
        expect(screen.getAllByText(/€11\.11.*€22\.22/)).toHaveLength(2);
        expect(screen.getAllByText("42")).toHaveLength(2);
    });

    it("asks before disabling a live promotion", async () => {
        await renderSection();
        fireEvent.click(
            screen.getByRole("button", {
                name: "internal.promotions.actions.disable",
            })
        );
        expect(setEnabled.mutate).not.toHaveBeenCalled();
        fireEvent.click(
            await screen.findByRole("button", {
                name: "internal.promotions.disable.confirm",
            })
        );
        expect(setEnabled.mutate).toHaveBeenCalledTimes(1);
        expect(setEnabled.mutate.mock.calls[0][0]).toBe(false);
    });

    it("enables a disabled promotion directly", async () => {
        await renderSection();
        fireEvent.click(
            screen.getByRole("button", {
                name: "internal.promotions.actions.enable",
            })
        );
        expect(setEnabled.mutate).toHaveBeenLastCalledWith(true);
    });
});

describe("PromotionForm", () => {
    it("refuses an empty form and says what is missing", async () => {
        await renderSection();
        await openCreateForm();
        submitForm();
        expect(
            screen.getByText("internal.promotions.issue.code")
        ).toBeInTheDocument();
        expect(
            screen.getByText("internal.promotions.issue.name")
        ).toBeInTheDocument();
        expect(
            screen.getByText("internal.promotions.issue.budget")
        ).toBeInTheDocument();
        expect(create.mutate).not.toHaveBeenCalled();
    });

    it("refuses an end before the start", async () => {
        await renderSection();
        await openCreateForm();
        fill("internal.promotions.form.code", "summer_26");
        fill("internal.promotions.form.name", "Summer");
        fill("internal.form.budget", "100");
        fill("internal.promotions.form.startsAt", "2026-12-20T10:00");
        fill("internal.promotions.form.endsAt", "2026-12-19T10:00");
        submitForm();
        expect(
            screen.getByText("internal.promotions.issue.window")
        ).toBeInTheDocument();
        expect(create.mutate).not.toHaveBeenCalled();
    });

    it("refuses a multiplier that does not boost anything", async () => {
        await renderSection();
        await openCreateForm();
        fill("internal.promotions.form.multiplier", "1");
        submitForm();
        expect(
            screen.getByText("internal.promotions.issue.multiplier")
        ).toBeInTheDocument();
    });

    it("creates an all-brands promotion with an uppercase code", async () => {
        await renderSection();
        await openCreateForm();
        fill("internal.promotions.form.code", "summer_26");
        fill("internal.promotions.form.name", " Summer ");
        fill("internal.form.budget", "100");
        submitForm();
        expect(create.mutate).toHaveBeenCalledTimes(1);
        expect(create.mutate.mock.calls[0][0]).toMatchObject({
            code: "SUMMER_26",
            name: "Summer",
            multiplier: 2,
            recipients: ["referrer", "referee", "welcome_bonus"],
            merchantIds: null,
            budget: 100,
        });
    });

    it("keeps the code fixed when editing", async () => {
        await renderSection();
        fireEvent.click(
            screen.getAllByRole("button", {
                name: "internal.promotions.actions.edit",
            })[0]
        );
        await screen.findByText(/internal.promotions.form.editTitle/);
        expect(label("internal.promotions.form.code")).toBeDisabled();
    });

    it("refuses a budget below what the promotion already used", async () => {
        await renderSection();
        fireEvent.click(
            screen.getAllByRole("button", {
                name: "internal.promotions.actions.edit",
            })[0]
        );
        await screen.findByText(/internal.promotions.form.editTitle/);
        fill("internal.form.budget", "100");
        fireEvent.click(
            screen.getByRole("button", {
                name: "internal.promotions.form.save",
            })
        );
        expect(
            screen.getByText("internal.promotions.issue.budgetBelowSpent")
        ).toBeInTheDocument();
        expect(update.mutate).not.toHaveBeenCalled();
    });

    it("closes without calling the API when nothing changed", async () => {
        await renderSection();
        fireEvent.click(
            screen.getAllByRole("button", {
                name: "internal.promotions.actions.edit",
            })[0]
        );
        await screen.findByText(/internal.promotions.form.editTitle/);
        fireEvent.click(
            screen.getByRole("button", {
                name: "internal.promotions.form.save",
            })
        );
        expect(update.mutate).not.toHaveBeenCalled();
        expect(
            screen.queryByText(/internal.promotions.form.editTitle/)
        ).not.toBeInTheDocument();
    });

    it("patches only the edited fields", async () => {
        await renderSection();
        fireEvent.click(
            screen.getAllByRole("button", {
                name: "internal.promotions.actions.edit",
            })[0]
        );
        await screen.findByText(/internal.promotions.form.editTitle/);
        fill("internal.form.budget", "2000");
        fireEvent.click(
            screen.getByRole("button", {
                name: "internal.promotions.form.save",
            })
        );
        expect(update.mutate).toHaveBeenCalledTimes(1);
        expect(update.mutate.mock.calls[0][0]).toEqual({ budget: 2000 });
    });

    it("labels the recipients as a group", async () => {
        await renderSection();
        await openCreateForm();
        expect(
            screen.getByRole("group", {
                name: "internal.promotions.form.recipients",
            })
        ).toBeInTheDocument();
    });
});
