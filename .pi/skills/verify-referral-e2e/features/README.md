# Referral chain verification map

Maintained source for what the chain does and how to prove each hop. Read this before driving, then use the matching file as the recipe. `H` stands for `.pi/skills/verify-referral-e2e/scripts/verify-referral.sh`.

## Baseline preconditions

- `H doctor` exits 0 with every line `ok`; `FRAK_E2E_STORE_PASSWORD` is exported.
- The store is `frak-dev-05` unless `--store` says otherwise: product `selling-plans-ski-wax`, plan "3 day subscription with 15% discount", store currency USD, reward "Up to $32".
- The dev Shopify app and the dev wallet must run the build you want to prove. A change merged to `dev` is deployed by CI; check the Deploy run before reading a failure as a regression.
- Dev writes happen: a share creates a reward code, a checkout creates one paid test order (and a Recharge subscription), a claim creates a wallet. Run each hop once, and read `ledger.jsonl` for what exists.

## Driving conventions

- One hop per `flow`; chain with `--from <run dir>`.
- A run that paid and then failed is continued from its run dir, never repeated: a second `checkout` buys again.
- A failed run writes `FAIL.png`, `FAIL.aria.yml` and the stack in `result.json`; exit 1. Exit 2 is a refusal before anything ran (unknown store, missing password, bad `--from`).

## Features

- [Share button](./share-button.md) — product-page "Share and earn": listener dialog, share link, reward code on `/install`.
- [Subscription checkout](./checkout.md) — referee buys the plan through a share link; thank-you card and its `/sharing` link.
- [Sharing page](./sharing-page.md) — wallet `/sharing` from a thank-you link or an SDK share, down to `/install`.
- [Reward-code claim](./claim-code.md) — a new wallet redeems the code and receives the referral.
- [Wallet plan view](./wallet-plan.md) — the plan item, its payments and the amounts the wallet shows.

Not mapped yet: Recharge renewal payments, payout settlement, the app-install handoff after `/install`, mobile viewport on the storefront.
