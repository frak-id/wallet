# Wallet plan view

A wallet that received a subscription referral lists it in "Earnings history" as "n of m payments"; its detail shows the subscription total, what is paid and what is still to come.

## Sub-features

- `wallet-home` the Pending balance and the earnings list.
- `wallet-history` `/history` with totals and every reward.
- `plan-detail` the sheet with "Subscription total", "Paid", "Still to come" and the payment rows.

## How to get to it (user POV)

- Log in, open the wallet, choose "View all" under Earnings history, choose the plan item.

## Driving it with verify-referral.sh

Preconditions: a persona that has a wallet.

- **Whole recipe.** `H flow wallet-plan --persona referrer` or `--from <claim-code run>`. Steps `01-home`, `02-history`, `03-plan-detail`, `04-plan-detail-bottom`.
- **Amounts.** `observed.totalEarnings` and `observed.plan` (`total`, `paid`, `stillToCome`, `payments`), read from the page text.
- **Plan item.** `getByRole("button", { name: /\d+ of \d+ payments/ })`; the run fails if the wallet has none.

## Gotchas

- "View all" appears only once the list is long; the flow records `observed.historyVia`.
- The wallet shows € whatever the store currency; only `/sharing`, `/install` and the listener carry the store currency.
- Payments stay "On its way" for 10+ minutes after the order.
