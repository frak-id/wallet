# Subscription plan

A campaign with the Subscriptions goal rewards the ambassador and the referred customer as the subscription goes on, not only at the first payment. The wizard builds the plan: the goal, a budget that sets the whole plan's cost aside for each new subscriber, a reward step with a progression, periods and a reward expiry, and a review of the plan.

## Sub-features

- `plan-goal` shows four goals on the demo store, which is connected to Recharge, so `radio "Subscriptions"` is enabled. The Goal tour has a second card on the picked goal.
- `plan-budget` shows the plan card (`data-tour="campaign-budget-plan"`) saying the cost of the whole plan is set aside from the budget.
- `plan-progression` offers `radiogroup "Reward progression"` with `Each renewal`, `Amount paid` (adds `spinbutton "Amount paid per reward"`) and `Time subscribed` (adds `spinbutton "Days per reward"`).
- `plan-periods` starts with one period, `button "Add a period"` splits the last one, each period has `spinbutton "Cost per reward"`, a `Use this split` recommendation and `spinbutton "Last payment of the period"`.
- `plan-expiry` sets `spinbutton "Days without a payment"` (1 to 365, default 90) in the "Reward expiry" card.
- `plan-review` names the rewarded action "Subscription started" (first payment of a Recharge subscription), puts the plan end under the progression ("Plan ends at payment 24"), says when each period's rewards unlock ("First payment → Renewal 2"), and lists "Cost per subscriber", the reward expiry, "Minimum first payment" and the payout delay "after each payment".
- `plan-config` is the "Configuration" tab of a live subscription campaign's detail sheet: what triggers it ("A customer starts a Recharge subscription", first reward, next rewards, plan end, payments counted, reward expiry), each recipient's ranges with when they unlock, the plan totals, conditions "Checked on the first payment of the subscription", and the payout delay after each payment.
- `plan-tours` opens `button "Help"` on the goal (2 cards), budget (5) and reward (9) steps; every card sits on a visible, on-screen element.

## How to get to it (user POV)

- Campaign list → `link "Create campaign"` → title → Continue → radio `Subscriptions` on the Goal step → Countries → Budget and schedule → Products → Rewards → Review.
- A saved subscription draft reopens on the same steps from its detail sheet's `link "Edit campaign"`.
- Campaign list → cell "Coffee Club Subscriptions" (`camp_009`) → `dialog` → `tab "Configuration"`.

## Driving it with verify-business.sh

Preconditions:

- `H doctor` is all `ok`; demo mode (default), whose store is Recharge-connected. The flow runs in `en-US` and `fr-FR`, at 1280 and 390.

- **Whole recipe.** `H flow F/subscription-plan.mjs [--locale fr-FR] [--width 390]`. Verdict `PASS`, steps `goal-subscriptions` through `review`.
- **Goal.** `getByRole("radio")` count is 4, `radio "Subscriptions"` is enabled; click it, then `button "Help"`: `Step 1 of 2`, highlights `campaign-goal` then `goal-subscription`.
- **Budget.** Fill `spinbutton "Budget amount"` with 5000 and pick `Start immediately`. The plan card is visible. Help walks 5 cards: period, amount, breakdown, plan, schedule.
- **Reward.** Each progression radio shows its own field and `Each renewal` removes both. Fill the first `Cost per reward`, click `Use this split`, `Add a period`, fill the second cost and its split, set the first `Last payment of the period` to 3, then `Until the end of the plan (24)`. Set `Days without a payment` to 120. Help walks 9 cards, from `campaign-reward-progression` to `campaign-reward-qualify`, including `campaign-reward-add-period` and `campaign-reward-expiry`.
- **Review.** `heading "Review"` (French `Vérification`), "Cost per subscriber" and "Reward expiry" are shown and `button "Publish"` is visible. The flow does not publish.
- **Configuration tab.** `H flow F/subscription-config.mjs [--locale fr-FR] [--width 390]`. Verdict `PASS`, step `config-tab`. Checks the trigger card ("At the first payment", "Each renewal", "At payment 12", "60 days without a payment"), the chips "Referred customers only" and "First payment amount … 20 €", and "14 days after each payment". The window grows to the sheet's height before the shot, so one image holds the whole tab.
- **Layout.** The flow injects `scripts/split-words.js` on the goal, budget, reward and review steps and fails on a word broken mid-word.
- **Tour cards.** After each `Next`, `.driver-active-element` carries the expected `data-tour` and passes `toBeVisible` and `toBeInViewport`; read it with `expect.poll`.

## Gotchas

- The reward step's Continue stays disabled until both periods end on a payment and carry a reward split; the footer says "Fix the plan periods to continue". Adding a period leaves the last one open-ended, so set the first period's end and then pick "Until the end of the plan".
- Once a period's recommendation is applied its `Use this split` button disappears; use `.first()` for the next one.
- The reward tour has 9 cards only on a subscription draft with a fixed or percentage model; Rewards by range has no periods card, and subscription ranges are disabled.
- The goal count of 4 depends on the demo store being connected to Recharge (`mock/merchants.json`, `useSubscriptionStatus` demo branch). A store without Recharge shows the goal disabled with a hint pointing to the "Connections" tab.
- Saving is faked in demo mode; the flow proves the form, not that the API accepts the plan.
- Below 768px the Continue footer is fixed over the form, so a full-page screenshot shows it over the middle of the page.
