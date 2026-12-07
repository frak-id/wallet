// subscription-plan: a Subscriptions campaign from the goal to the review (progressions, periods, reward expiry, budget plan card), the Help tour of the goal, reward and budget steps with every card on a visible target, and a layout audit.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lang, openFromSidebar } from "./nav.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const detector = readFileSync(join(here, "../scripts/split-words.js"), "utf8");

const NAMES = {
    en: {
        list: "All campaigns",
        create: "Create campaign",
        basics: "Campaign basics",
        title: "Campaign title",
        continue: "Continue",
        help: "Help",
        next: "Next",
        done: "Done",
        subscriptions: /^Subscriptions/,
        sales: /^Sales/,
        countries: "Choose countries",
        search: "Search",
        budget: "Budget amount",
        immediate: /^Start immediately/,
        allProducts: /^All products/,
        fixed: /^Fixed amount/,
        progression: "Reward progression",
        cycle: /^Each renewal/,
        amount: /^Amount paid/,
        duration: /^Time subscribed/,
        stepAmount: "Amount paid per reward",
        stepDays: "Days per reward",
        reward: "Cost per reward",
        addPeriod: "Add a period",
        useSplit: "Use this split",
        untilEnd: /^Until the end of the plan/,
        lastOfPeriod: "Last payment of the period",
        lastRewardOfPeriod: "Last reward of the period",
        expiry: "Days without a payment",
        planTotals: "Plan totals per subscriber",
        costPerSubscriber: "Cost per subscriber",
        rewardExpiry: "Reward expiry",
        review: "Review",
        publish: "Publish",
        progress: (current, total) => `Step ${current} of ${total}`,
    },
    fr: {
        list: "Toutes les campagnes",
        create: "Créer une campagne",
        basics: "Informations de base",
        title: "Titre de la campagne",
        continue: "Continuer",
        help: "Aide",
        next: "Suivant",
        done: "Terminer",
        subscriptions: /^Abonnements/,
        sales: /^Ventes/,
        countries: "Choisir des pays",
        search: "Rechercher",
        budget: "Montant du budget",
        immediate: /^Démarrer immédiatement/,
        allProducts: /^Tous les produits/,
        fixed: /^Montant fixe/,
        progression: "Progression des récompenses",
        cycle: /^Chaque renouvellement/,
        amount: /^Montant payé/,
        duration: /^Durée d’abonnement/,
        stepAmount: "Montant payé par récompense",
        stepDays: "Jours par récompense",
        reward: "Coût par récompense",
        addPeriod: "Ajouter une période",
        useSplit: "Utiliser cette répartition",
        untilEnd: /^Jusqu’à la fin du plan/,
        lastOfPeriod: "Dernier paiement de la période",
        lastRewardOfPeriod: "Dernière récompense de la période",
        expiry: "Jours sans paiement",
        planTotals: "Totaux du plan par abonné",
        costPerSubscriber: "Coût par abonné",
        rewardExpiry: "Expiration des récompenses",
        review: "Vérification",
        publish: "Publier",
        progress: (current, total) => `Étape ${current} sur ${total}`,
    },
};

const GOAL_TOUR = ["campaign-goal", "goal-subscription"];
const BUDGET_TOUR = [
    "campaign-budget-period",
    "campaign-budget-amount",
    "campaign-budget-breakdown",
    "campaign-budget-plan",
    "campaign-budget-schedule",
];
const REWARD_TOUR = [
    "campaign-reward-progression",
    "campaign-reward-model",
    "campaign-reward-cost",
    "campaign-reward-split",
    "campaign-reward-add-period",
    "campaign-reward-eligibility",
    "campaign-reward-expiry",
    "campaign-reward-lockup",
    "campaign-reward-qualify",
];

export default async ({ page, step, expect }) => {
    const t = NAMES[await lang(page)];
    const heading = page.getByRole("heading", { level: 1 });
    const main = page.getByRole("main");
    const card = page.locator(".driver-popover");
    const progress = card.locator(".driver-popover-progress-text");
    const help = page.getByRole("button", { name: t.help, exact: true });
    const continueButton = page.getByRole("button", {
        name: t.continue,
        exact: true,
    });
    const findings = [];

    // The URL changes before the next screen renders: wait on the heading.
    const next = async (segment) => {
        const before = await heading.textContent();
        await expect(continueButton).toBeEnabled();
        await continueButton.click();
        await expect(page).toHaveURL(new RegExp(`/${segment}$`));
        await expect(heading).not.toHaveText(before);
    };

    const auditLayout = async (name) => {
        await page.addScriptTag({ content: detector });
        const splits = await page.evaluate(() => window.__splitWords());
        for (const split of splits.filter((s) => s.cls === "word")) {
            findings.push(`${name}: "${split.word}" in ${split.path}`);
        }
    };

    // Each card sits on its own visible, on-screen target, in order.
    const walkTour = async (name, targets) => {
        await help.click();
        await expect(card).toHaveAttribute("role", "dialog");
        await expect(progress).toHaveText(t.progress(1, targets.length));
        for (const [index, target] of targets.entries()) {
            await expect(progress).toHaveText(
                t.progress(index + 1, targets.length)
            );
            await expect
                .poll(
                    () =>
                        page.evaluate(
                            () =>
                                document
                                    .querySelector(".driver-active-element")
                                    ?.getAttribute("data-tour") ?? null
                        ),
                    { message: `${name} card ${index + 1}` }
                )
                .toBe(target);
            const highlighted = page.locator(".driver-active-element");
            await expect(highlighted).toBeVisible();
            await expect(highlighted).toBeInViewport();
            await expect(card).toBeVisible();
            if (index === 0) await step(`${name}-tour-first`);
            if (index < targets.length - 1) {
                await card.getByRole("button", { name: t.next }).click();
            }
        }
        await step(`${name}-tour-last`);
        await card.getByRole("button", { name: t.done }).click();
        await expect(card).toHaveCount(0);
    };

    await openFromSidebar(page, "/campaigns/list");
    await expect(
        page.getByRole("heading", { name: t.list, level: 1 })
    ).toBeVisible();
    await main.getByRole("link", { name: t.create }).click();
    await expect(
        page.getByRole("heading", { name: t.basics, level: 1 })
    ).toBeVisible();
    await page.getByRole("textbox", { name: t.title }).fill("Verify plan");
    await next("goals");

    // The demo store is connected to Recharge: four goals, Subscriptions enabled.
    const subscriptions = page.getByRole("radio", { name: t.subscriptions });
    await expect(page.getByRole("radio")).toHaveCount(4);
    await expect(subscriptions).toBeEnabled();
    await subscriptions.click();
    await expect(subscriptions).toBeChecked();
    await step("goal-subscriptions");
    await walkTour("goal", GOAL_TOUR);
    await auditLayout("goals");

    await next("territory");
    await page.getByRole("combobox", { name: t.countries }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: t.search }).fill("France");
    await dialog.getByRole("checkbox", { name: "France" }).click();
    await page.keyboard.press("Escape");
    await next("budget");

    await page.getByRole("spinbutton", { name: t.budget }).fill("5000");
    await page.getByText(t.immediate).first().click();
    await expect(
        page.locator('[data-tour="campaign-budget-plan"]')
    ).toBeVisible();
    await step("budget-plan-card");
    await walkTour("budget", BUDGET_TOUR);
    await auditLayout("budget");

    await next("products");
    await expect(
        page.getByRole("radio", { name: t.allProducts })
    ).toBeChecked();
    await step("products");
    await next("reward");

    // Reward step: one progression after the other, each with its own fields.
    const progression = page.getByRole("radiogroup", { name: t.progression });
    await expect(progression).toBeVisible();
    await expect(progression.getByRole("radio")).toHaveCount(3);
    await page.getByRole("radio", { name: t.fixed }).click();

    await progression.getByRole("radio", { name: t.amount }).click();
    await expect(
        page.getByRole("spinbutton", { name: t.stepAmount })
    ).toBeVisible();
    await page.getByRole("spinbutton", { name: t.stepAmount }).fill("30");
    await step("reward-progression-amount");

    await progression.getByRole("radio", { name: t.duration }).click();
    await expect(
        page.getByRole("spinbutton", { name: t.stepDays })
    ).toBeVisible();
    await page.getByRole("spinbutton", { name: t.stepDays }).fill("30");
    await step("reward-progression-duration");

    await progression.getByRole("radio", { name: t.cycle }).click();
    await expect(
        page.getByRole("spinbutton", { name: t.stepAmount })
    ).toHaveCount(0);
    await expect(
        page.getByRole("spinbutton", { name: t.stepDays })
    ).toHaveCount(0);

    const costs = page.getByRole("spinbutton", { name: t.reward });
    const useSplit = page.getByRole("button", { name: t.useSplit });
    await costs.first().fill("10");
    await useSplit.first().click();
    await page.getByRole("button", { name: t.addPeriod }).click();
    await expect(costs).toHaveCount(2);
    await costs.nth(1).fill("5");
    await useSplit.first().click();
    await page
        .getByRole("spinbutton", { name: t.lastOfPeriod })
        .first()
        .fill("3");
    await page.getByRole("button", { name: t.untilEnd }).click();
    await step("reward-period-added");

    const expiry = page.getByRole("spinbutton", { name: t.expiry });
    await expect(expiry).toBeVisible();
    await expiry.fill("120");
    await expect(expiry).toHaveValue("120");
    await expect(page.getByText(t.planTotals)).toBeVisible();
    await step("reward-expiry");
    await walkTour("reward", REWARD_TOUR);
    await auditLayout("reward");

    await next("validation");
    await expect(
        page.getByRole("heading", { name: t.review, level: 1 })
    ).toBeVisible();
    await expect(main.getByText(t.costPerSubscriber).first()).toBeVisible();
    await expect(main.getByText(t.rewardExpiry).first()).toBeVisible();
    await expect(main.getByText(/120/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: t.publish })).toBeVisible();
    await step("review");
    await auditLayout("review");

    if (findings.length) {
        throw new Error(
            `${findings.length} word(s) broken mid-word:\n${[...new Set(findings)].join("\n")}`
        );
    }
};
