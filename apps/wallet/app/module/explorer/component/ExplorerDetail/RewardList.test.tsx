import type { EstimatedReward } from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import { CalendarIcon, CoinsIcon } from "@frak-labs/design-system/icons";
import { formatAmountRange } from "@frak-labs/wallet-shared";
import { fireEvent, render, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import { enTranslate } from "@/tests/helpers/enTranslate";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import type { CampaignView } from "../../campaignView";
import { buildRewardOffer, type RewardOffer } from "../../rewardOffer";
import { RewardList } from "./RewardList";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: enTranslate, i18n: { language: "en" } }),
}));

function money(eur: number) {
    return { amount: eur, eurAmount: eur, usdAmount: eur, gbpAmount: eur };
}

function fixed(eur: number): EstimatedReward {
    return { payoutType: "fixed", amount: money(eur) };
}

type Tier = [min: number, max: number | undefined, value: number];

function tieredOn(
    tierField: string,
    tiers: Tier[],
    unit: "eur" | "percent" = "eur"
): EstimatedReward {
    return {
        payoutType: "tiered",
        tierField,
        tiers: tiers.map(([minValue, maxValue, value]) =>
            unit === "eur"
                ? { minValue, maxValue, amount: money(value) }
                : { minValue, maxValue, percent: value }
        ),
    };
}

function tiered(tiers: Tier[]): EstimatedReward {
    return tieredOn("purchase.amount", tiers);
}

const baseView: CampaignView = {
    status: "live",
    isPlan: false,
    headlineUpTo: false,
    headlineFrom: false,
    headlinePercent: false,
    refereePlanUpTo: false,
    refereePlanFrom: false,
    refereePlanPercent: false,
    isImmediate: true,
    hasProductScope: false,
};

const harmoReferrer = tiered([
    [30, 50, 8],
    [50, undefined, 18],
]);
const harmoReferee = tiered([
    [30, 50, 2],
    [50, undefined, 5],
]);

const harmoView: CampaignView = {
    ...baseView,
    referrer: harmoReferrer,
    referee: harmoReferee,
    minPurchaseAmount: 30,
};

const harmoOffer: RewardOffer = {
    purchase: {
        source: "welcome",
        cashback: harmoReferee,
        welcomeBonus: harmoReferrer,
        amount: formatAmount(23),
    },
    share: { amount: formatAmount(18) },
};

const row = (label: string) => new RegExp(`^${label}`);

function renderList(view: CampaignView, offer: RewardOffer) {
    return render(
        <RewardList view={view} offer={offer} merchantName="Harmo" />
    );
}

describe("RewardList", () => {
    test("lists the welcome cashback and the referral with their top amounts", () => {
        const { getByRole } = renderList(harmoView, harmoOffer);

        expect(
            getByRole("button", { name: row("Welcome cashback") }).textContent
        ).toBe(`Welcome cashback${formatAmount(23)}`);
        expect(
            getByRole("button", { name: row("Referrals") }).textContent
        ).toBe(`Referrals${formatAmount(18)}`);
    });

    test.for([
        [
            "friend",
            "Referral cashback",
            "Paid into your wallet after your purchase at Harmo, thanks to the friend who referred you.",
        ],
        [
            "standard",
            "Cashback",
            "Paid into your wallet after your purchase at Harmo.",
        ],
    ] as const)(
        "words the %s purchase row with its own label and note",
        ([source, label, note]) => {
            const { getByRole, getByText } = renderList(baseView, {
                purchase: { source, cashback: fixed(5), amount: "5 €" },
            });

            const trigger = getByRole("button", { name: row(label) });
            fireEvent.click(trigger);

            expect(trigger).toHaveAttribute("aria-expanded", "true");
            expect(getByText(note)).toBeInTheDocument();
        }
    );

    test("shows only the referral row when there is no purchase offer", () => {
        const { getAllByRole } = renderList(
            { ...baseView, referrer: fixed(5) },
            { share: { amount: "5 €" } }
        );

        expect(
            getAllByRole("button").map((button) => button.textContent)
        ).toEqual(["Referrals5 €"]);
    });

    test("keeps each panel inert until its row is clicked", () => {
        const { getByRole, container } = renderList(harmoView, harmoOffer);
        const trigger = getByRole("button", {
            name: row("Welcome cashback"),
        });
        const panel = container.querySelector(
            `#${CSS.escape(trigger.getAttribute("aria-controls") ?? "")}`
        );

        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(panel).toHaveAttribute("inert");

        fireEvent.click(trigger);

        expect(trigger).toHaveAttribute("aria-expanded", "true");
        expect(panel).not.toHaveAttribute("inert");
    });

    test("unfolds the purchase tiers into a basket table", () => {
        const { getByRole, getAllByRole } = renderList(harmoView, harmoOffer);
        fireEvent.click(
            getByRole("button", {
                name: row("Welcome cashback"),
            })
        );

        const table = getAllByRole("table", { hidden: true })[0];
        const rows = within(table)
            .getAllByRole("row", { hidden: true })
            .map((row) => row.textContent);

        expect(rows).toEqual([
            "Your basketCashbackWelcome bonus",
            `${formatAmountRange(30, 50)}${formatAmount(2)}${formatAmount(8)}`,
            `${formatAmount(50)} and above${formatAmount(5)}${formatAmount(18)}`,
        ]);
    });

    test("keeps the one-time welcome bonus in its own column", () => {
        const view = {
            ...baseView,
            referee: fixed(5),
            welcomeBonus: fixed(18),
        };
        const offer = buildRewardOffer(
            view,
            {
                frakReferral: { claimedMerchantIds: [] },
                merchantReferrer: null,
                crossMerchantReferrer: null,
            },
            "harmo"
        );
        const { getByRole, getAllByRole } = renderList(view, offer);
        fireEvent.click(getByRole("button", { name: row("Welcome cashback") }));

        const rows = within(getAllByRole("table", { hidden: true })[0])
            .getAllByRole("row", { hidden: true })
            .map((row) => row.textContent);

        expect(rows).toEqual([
            "Your basketCashbackWelcome bonus",
            `Every purchase${formatAmount(5)}${formatAmount(18)}`,
        ]);
    });

    test("unfolds the referral into your and your friend's amounts", () => {
        const { getByRole, getAllByRole } = renderList(harmoView, harmoOffer);
        fireEvent.click(
            getByRole("button", {
                name: row("Referrals"),
            })
        );

        const referralTable = getAllByRole("table", { hidden: true })[1];
        const rows = within(referralTable)
            .getAllByRole("row", { hidden: true })
            .map((row) => row.textContent);

        expect(rows[0]).toBe("Your friend's basketYouYour friend");
        expect(rows[1]).toContain(formatAmount(8));
        expect(rows[1]).toContain(formatAmount(2));
    });

    test("adds the fact rows only for the facts the campaign has", () => {
        const { queryByText, rerender } = renderList(baseView, {});

        expect(queryByText("Earnings availability")).toBeInTheDocument();
        expect(queryByText("Minimum purchase amount")).not.toBeInTheDocument();
        expect(queryByText(/^Ends in/)).not.toBeInTheDocument();

        rerender(
            <RewardList
                view={{
                    ...baseView,
                    minPurchaseDisplay: formatAmount(30),
                    hasProductScope: true,
                    daysRemaining: 23,
                    formattedEndDate: "31/12/2026",
                }}
                offer={{}}
                merchantName="Harmo"
            />
        );

        expect(queryByText("Ends in 23 days")).toBeInTheDocument();
        expect(queryByText("31/12/2026")).toBeInTheDocument();
        expect(queryByText("Minimum purchase amount")).toBeInTheDocument();
        expect(queryByText("On selected products only")).toBeInTheDocument();
    });

    test("puts the end date inside the referral row, then the other facts", () => {
        const { getByText } = renderList(
            {
                ...harmoView,
                daysRemaining: 23,
                formattedEndDate: "31/12/2026",
                minPurchaseDisplay: formatAmount(30),
            },
            harmoOffer
        );
        const labels = [
            "Welcome cashback",
            "Referrals",
            "Ends in 23 days",
            "Earnings availability",
            "Minimum purchase amount",
        ].map((label) => getByText(label));

        for (const [i, label] of labels.slice(1).entries()) {
            expect(
                labels[i].compareDocumentPosition(label) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        }
    });

    test("draws the coins next to each reward amount and the calendar next to the end date", () => {
        const { container, getByText } = renderList(
            {
                ...harmoView,
                daysRemaining: 23,
                formattedEndDate: "31/12/2026",
            },
            harmoOffer
        );
        const pathOf = (icon: ReactElement) =>
            render(icon).container.querySelector("path")?.getAttribute("d");
        const iconBefore = (el: Element | null) =>
            el?.querySelector("svg path")?.getAttribute("d");

        const amounts = [...container.querySelectorAll("button")].map(
            (button) => button.lastElementChild?.firstElementChild
        );
        for (const amount of amounts) {
            expect(iconBefore(amount ?? null)).toBe(pathOf(<CoinsIcon />));
        }
        expect(iconBefore(getByText("31/12/2026"))).toBe(
            pathOf(<CalendarIcon />)
        );
        expect(
            getByText(
                "Earnings availability"
            ).parentElement?.parentElement?.querySelector("svg")
        ).toBeNull();
    });
});

const QUANTITY = "purchase.matchedQuantity";

function shareTables(referrer: EstimatedReward, referee: EstimatedReward) {
    const { getByRole, getAllByRole } = renderList(
        { ...baseView, referrer, referee },
        { share: { amount: "5 €" } }
    );
    fireEvent.click(getByRole("button", { name: row("Referrals") }));
    return getAllByRole("table", { hidden: true }).map((table) =>
        within(table)
            .getAllByRole("row", { hidden: true })
            .map((tableRow) => tableRow.textContent)
    );
}

describe("RewardList tier units", () => {
    test("labels quantity tiers in items, not euros", () => {
        expect(
            shareTables(
                tieredOn(QUANTITY, [
                    [1, 3, 2],
                    [3, undefined, 5],
                ]),
                tieredOn(QUANTITY, [
                    [1, 3, 1],
                    [3, undefined, 3],
                ])
            )
        ).toEqual([
            [
                "Items your friend buysYouYour friend",
                `1–2 items${formatAmount(2)}${formatAmount(1)}`,
                `3 items or more${formatAmount(5)}${formatAmount(3)}`,
            ],
        ]);
    });

    test.for([
        ["a gap before the next tier", 3, ["1–2 items", "3 items or more"]],
        ["a touching tier one item up", 2, ["1 item", "2 items or more"]],
    ] as const)("counts the items of a tier with %s", ([, next, labels]) => {
        const reward = tieredOn(QUANTITY, [
            [1, 2, 2],
            [next, undefined, 5],
        ]);
        const [table] = shareTables(reward, fixed(1));

        expect(table.slice(1)).toEqual([
            `${labels[0]}${formatAmount(2)}`,
            `${labels[1]}${formatAmount(5)}`,
        ]);
    });

    test("gives rewards tiered on different fields one table each", () => {
        expect(
            shareTables(
                tieredOn("purchase.amount", [
                    [0, 50, 5],
                    [50, undefined, 10],
                ]),
                tieredOn(QUANTITY, [
                    [1, 3, 1],
                    [3, undefined, 3],
                ])
            )
        ).toEqual([
            [
                "Your friend's basketYou",
                `Under ${formatAmount(50)}${formatAmount(5)}`,
                `${formatAmount(50)} and above${formatAmount(10)}`,
            ],
            [
                "Items your friend buysYour friend",
                `1–2 items${formatAmount(1)}`,
                `3 items or more${formatAmount(3)}`,
            ],
        ]);
    });

    test("heads eligible-product tiers with the products and keeps the cells short", () => {
        const eligible = (low: number, high: number) =>
            tieredOn(
                "purchase.matchedAmount",
                [
                    [0, 100, low],
                    [100, undefined, high],
                ],
                "percent"
            );

        expect(shareTables(eligible(10, 15), eligible(5, 8))).toEqual([
            [
                "Eligible productsYouYour friend",
                `Under ${formatAmount(100)}10%5%`,
                `${formatAmount(100)} and above15%8%`,
            ],
        ]);
    });

    test("keeps a reward without tiers on the basket, beside item or eligible-product tiers", () => {
        const wholeBasket: EstimatedReward = {
            payoutType: "percentage",
            percent: 8,
            percentOf: "purchase_amount",
        };

        expect(
            shareTables(
                tieredOn(
                    "purchase.matchedAmount",
                    [
                        [0, 100, 10],
                        [100, undefined, 15],
                    ],
                    "percent"
                ),
                wholeBasket
            )
        ).toEqual([
            [
                "Eligible productsYou",
                `Under ${formatAmount(100)}10%`,
                `${formatAmount(100)} and above15%`,
            ],
            ["Your friend's basketYour friend", "Every purchase8%"],
        ]);
    });

    test("heads flat percentages of eligible products with the products too", () => {
        const ofEligible = (percent: number): EstimatedReward => ({
            payoutType: "percentage",
            percent,
            percentOf: "matched_items_amount",
        });

        expect(shareTables(ofEligible(10), ofEligible(5))).toEqual([
            ["Eligible productsYouYour friend", "Every purchase10%5%"],
        ]);
    });
});
