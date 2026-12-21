# Subscription checkout

A referee follows a share link, buys the Recharge subscription plan with the Shopify test gateway, and lands on a thank-you page whose Frak card offers "Share & earn".

## Sub-features

- `landing` opens the share link; `fCtx` is stripped from the URL once the listener has read it.
- `plan-cart` adds the plan with `POST /cart/add.js` and checks the cart line is on the plan.
- `pay` fills checkout and pays with card `1` / `1230` / `123`.
- `thank-you` shows "Confirmation #…" and a "Share & earn" link to `/sharing` carrying `currency=usd`.

## How to get to it (user POV)

- Open a friend's share link, choose the subscription option, Add to cart, Checkout.

## Driving it with verify-referral.sh

Preconditions: a `share` run dir; this flow pays for a real test order.

- **Whole recipe.** `H flow checkout --from <share run>`. Records `created.orders` (the buyer email, as soon as the thank-you page loads), `observed.confirmation` and `created.sharingLinks`.
- **Plan guard.** The flow reads `/products/<handle>.js`, finds the plan by its label, adds it, and fails before checkout if no cart line has `selling_plan_allocation` for that label or the plan id differs from `stores.json`.
- **Card.** Click the "Card number" iframe, then type `1`, Tab, `1230`, Tab, `123`; filling fields by title misroutes.
- **Currency.** `new URL(href).searchParams.get("currency")` of the "Share & earn" link equals `stores.json` currency.

## Gotchas

- Run it once. A second run buys again. If it paid and then failed, the order is already in the ledger under its email; fix the flow and continue with the other hops.
- The thank-you page opens only in the session that paid: the URL redirects to the storefront in a new browser, so the `/sharing` link cannot be recovered afterwards.
- The theme's own add-to-cart is flaky and sometimes sends `selling_plan: null`, which makes a one-time order.
- Every visit through a share link fires the Test 4 and Test 5 referral campaigns on frak-dev-05 (about 5.58 € each), so one run is one visit.
- The storefront answers 302 to `/password` until unlocked.
- Plan payments settle slowly: "On its way" stays for 10+ minutes.
