// tours: each page tour from its Help button, every step on its data-tour target, the full tour from a page tour, every campaign wizard step's tour, and wizard tours that change with the choice made.
import { lang, openFromSidebar } from "./nav.mjs";

const NAMES = {
    en: {
        help: "Help",
        next: "Next",
        done: "Done",
        fullTour: "Show the full tour",
        skip: "Skip tour",
        draft: "Draft",
        edit: "Edit campaign",
        continue: "Continue",
        back: "Back",
        sales: /^Sales/,
        selectedProducts: /^Selected products/,
        allProducts: /^All products/,
        byRange: /^Rewards by range/,
        salesGoal: "Sales goal",
        progress: (current, total) => `Step ${current} of ${total}`,
    },
    fr: {
        help: "Aide",
        next: "Suivant",
        done: "Terminer",
        fullTour: "Afficher la visite complète",
        skip: "Passer la visite",
        draft: "Brouillon",
        edit: "Modifier la campagne",
        continue: "Continuer",
        back: "Retour",
        sales: /^Ventes/,
        selectedProducts: /^Produits choisis/,
        allProducts: /^Tous les produits/,
        byRange: /^Récompenses par paliers/,
        salesGoal: "Objectif Ventes",
        progress: (current, total) => `Étape ${current} sur ${total}`,
    },
};

const DRAFT = "Draft Campaign - Registration Focus";

const WELCOME = [
    null,
    "nav-stores",
    "store-budget",
    null,
    "nav-campaigns",
    "nav-members",
    "account-menu",
    "page-tour-button",
];

const BASICS = [
    "wizard-steps",
    "campaign-title",
    "campaign-store",
    "campaign-currency",
    "campaign-save-draft",
];

// camp_003 is a Registration draft: no Products step, a fixed reward, multi-level off.
const WIZARD_TOURS = [
    [
        "goals",
        "wizard-goals",
        ["campaign-goal", "goal-subscription", "campaign-goal"],
    ],
    [
        "territory",
        "wizard-territory",
        ["campaign-countries", "campaign-special-categories"],
    ],
    [
        "budget",
        "wizard-budget",
        [
            "campaign-budget-period",
            "campaign-budget-amount",
            "campaign-budget-breakdown",
            "campaign-budget-schedule",
        ],
    ],
    [
        "reward",
        "wizard-reward",
        [
            "campaign-reward-model",
            "campaign-reward-cost",
            "campaign-reward-split",
            "campaign-reward-qualify",
        ],
    ],
    ["referral-chain", "wizard-chain", ["campaign-chain-toggle"]],
    ["validation", "wizard-review", ["campaign-summary", "campaign-publish"]],
];

const CHAIN_ON = [
    "campaign-chain-toggle",
    "campaign-chain-share",
    "campaign-chain-levels",
    "campaign-chain-preview",
];

const PRODUCTS_SELECTED = [
    "campaign-products-scope",
    "campaign-products-predicate",
    "campaign-products-values",
    "campaign-products-predicate",
];

const REWARD_SALES_FIXED = 6;
const REWARD_SALES_RANGES = [
    "campaign-reward-model",
    "campaign-reward-tiers",
    "campaign-reward-add-tier",
    "campaign-reward-lockup",
    "campaign-reward-qualify",
];

export default async ({ page, step, expect }) => {
    const t = NAMES[await lang(page)];
    const card = page.locator(".driver-popover");
    const progress = card.locator(".driver-popover-progress-text");
    const help = page.getByRole("button", { name: t.help, exact: true });

    const expectHighlight = async (target, label) => {
        // driver.js moves the highlight after its ~400 ms step animation.
        await expect
            .poll(
                () =>
                    page.evaluate(
                        () =>
                            document
                                .querySelector(".driver-active-element")
                                ?.getAttribute("data-tour") ?? null
                    ),
                { message: `${label} highlight` }
            )
            .toBe(target);
    };

    const openTour = async (total, { keyboard = false } = {}) => {
        if (keyboard) {
            await help.focus();
            await page.keyboard.press("Enter");
        } else {
            await help.click();
        }
        await expect(card).toHaveAttribute("role", "dialog");
        // The tour must survive the cancelled start of the one it superseded.
        await page.waitForTimeout(1500);
        await expect(card).toBeVisible();
        await expect(progress).toHaveText(t.progress(1, total));
        await expect(help).toHaveAttribute("aria-expanded", "true");
    };

    const walkTour = async (name, targets, { fullTour = true } = {}) => {
        await expect(
            card.getByRole("button", { name: t.fullTour })
        ).toHaveCount(fullTour ? 1 : 0);
        for (const [index, target] of targets.entries()) {
            await expect(progress).toHaveText(
                t.progress(index + 1, targets.length)
            );
            await expectHighlight(target, `${name} step ${index + 1}`);
            if (index === 0) await step(`${name}-first`);
            if (index < targets.length - 1) {
                await card.getByRole("button", { name: t.next }).click();
            }
        }
        await step(`${name}-last`);
        await card.getByRole("button", { name: t.done }).click();
        await expect(card).toHaveCount(0);
        await expect(help).toHaveAttribute("aria-expanded", "false");
    };

    // Opened from the keyboard: WebKit does not focus a clicked button.
    await openTour(4, { keyboard: true });
    await walkTour("stores", [null, "store-budget", "store-edit", "add-store"]);
    await expect(help).toBeFocused();

    await openTour(4);
    await card.getByRole("button", { name: t.fullTour }).click();
    for (const [index, target] of WELCOME.entries()) {
        await expect(progress).toHaveText(
            t.progress(index + 1, WELCOME.length)
        );
        await expectHighlight(target, `welcome step ${index + 1}`);
        const isLast = index === WELCOME.length - 1;
        await expect(card.getByRole("button", { name: t.skip })).toHaveCount(
            isLast ? 0 : 1
        );
        if (index === 3 || isLast) await step(`welcome-${index + 1}`);
        if (!isLast) await card.getByRole("button", { name: t.next }).click();
    }
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);

    await openFromSidebar(page, "/members");
    await openTour(3);
    await walkTour("members", [
        "members-table",
        "members-filters",
        "members-push-tab",
    ]);

    await openFromSidebar(page, "/campaigns/list");
    await openTour(4);
    await walkTour("campaigns-list", [
        "campaigns-tabs",
        "campaigns-table",
        "campaigns-table",
        "new-campaign",
    ]);

    await page.getByRole("tab", { name: t.draft }).click();
    await page.getByRole("cell", { name: DRAFT, exact: true }).click();
    await page
        .getByRole("dialog", { name: DRAFT })
        .getByRole("link", { name: t.edit })
        .click();
    await expect(page).toHaveURL(/\/campaigns\/draft\/camp_003$/);
    await openTour(BASICS.length);
    await walkTour("wizard-basics", BASICS, { fullTour: false });

    const heading = page.getByRole("heading", { level: 1 });
    const continueButton = page.getByRole("button", {
        name: t.continue,
        exact: true,
    });
    const backButton = page.getByRole("button", { name: t.back, exact: true });
    // The URL changes before the next screen renders: wait on the heading.
    const goTo = async (segment, button) => {
        const url = new RegExp(`/camp_003/${segment}$`);
        while (!url.test(page.url())) {
            const before = await heading.textContent();
            await button.click();
            await expect(heading).not.toHaveText(before);
        }
    };
    // A choice inside the highlighted card updates the open tour in place, on its current step.
    const choose = async (control, total, name) => {
        await control.click();
        await expect(progress).toHaveText(t.progress(1, total));
        await step(name);
    };

    for (const [segment, name, targets] of WIZARD_TOURS) {
        await goTo(segment, continueButton);
        await openTour(targets.length);
        if (segment === "referral-chain") {
            await choose(page.getByRole("switch"), CHAIN_ON.length, "chain-on");
            await walkTour(name, CHAIN_ON, { fullTour: false });
            await page.getByRole("switch").click();
            continue;
        }
        await walkTour(name, targets, { fullTour: false });
    }

    // Switching the draft to Sales brings the Products step and the order-based reward types.
    await goTo("goals", backButton);
    await openTour(3);
    await choose(page.getByRole("radio", { name: t.sales }), 3, "goal-sales");
    await card.getByRole("button", { name: t.next }).click();
    await card.getByRole("button", { name: t.next }).click();
    await expect(card).toHaveAccessibleName(t.salesGoal);
    await card.getByRole("button", { name: t.done }).click();
    await expect(card).toHaveCount(0);

    await goTo("products", continueButton);
    await openTour(1);
    await choose(
        page.getByRole("radio", { name: t.selectedProducts }),
        PRODUCTS_SELECTED.length,
        "products-selected"
    );
    await walkTour("wizard-products", PRODUCTS_SELECTED, { fullTour: false });
    await page.getByRole("radio", { name: t.allProducts }).click();

    await goTo("reward", continueButton);
    await openTour(REWARD_SALES_FIXED);
    await choose(
        page.getByRole("radio", { name: t.byRange }),
        REWARD_SALES_RANGES.length,
        "reward-ranges"
    );
    await walkTour("wizard-reward-ranges", REWARD_SALES_RANGES, {
        fullTour: false,
    });
};
