# Subscription campaigns: progressive rewards (Recharge first)

Status: built in PR #541, not run against Recharge yet (Step 0 still open). Decisions agreed on 2026-11-24; step progressions and lazy resolution added on 2026-11-26 for a Recharge-heavy prospect (multiple schedules per subscriber, variable frequency, items changed between shipments). No new table; five columns and three indexes on existing tables, with their dev and local migrations written (`drizzle/dev/0055`, `drizzle/local/0053`); the production migration is generated at release. Reviewed end to end on 2026-12-14 before a first one-brand run: see [Decisions of 2026-12-14](#decisions-of-2026-12-14), [Open before release](#open-before-release) and the operations runbook `docs/runbooks/subscription-rewards-pilot.md`.

Vocabulary: the code and this document say **step** and **cycle**; the dashboard and the Shopify app say **reward** (what a plan pays) and **payment** (what earns it). In the dashboard the plan's cost is **Cost per subscriber**, one period's is **Cost per reward**, and what the plan sets aside from the budget is **set aside**, never "reserved". Identifiers (`inactivityDays`, `stepBy`, `subscriptionReserve`) keep their names; only the displayed text changed.
Inputs: the backend reward pipeline as of `dev` on 2026-11-24, the Recharge API v2 (`2021-11`) docs, Shopify Admin API `2026-10`.

## Decisions

- Recharge is the first provider. Subscriptions are resolved behind one interface, so other subscription apps (Skio, Loop, Appstle, Shopify Subscriptions) and custom/WooCommerce/PrestaShop subscriptions plug in later without changing the model. Each one needs its own API or webhooks: see Later resolvers.
- A subscription campaign is a **purchase campaign** (`purchase` trigger) under its own **Subscriptions** goal (`metadata.goal = "subscription"`), listed under Sales. Picking it opens a plan (`rule.subscription`); going back to Sales drops the plan and its step rewards. No new trigger.
- Rewards are paid **per step**; the subscription checkout is step 1, priced on its own payment. Plans pay fixed or percentage rewards; tiered is rejected at publish. What earns the later steps is the campaign's **progression** (`rule.subscription.stepBy`). Referrer and referee are configured separately.
  - `cycle` (default): one step per paid billing cycle. Steps can be **fixed** or a **percentage** of that cycle's payment.
  - `amount`: one step each time the subscriber has paid `stepAmount` more after the first cycle, summed across every order (several schedules, merged or not, skipped items, changed frequency). Steps are **fixed** or a **percentage of `stepAmount`**, so they are exact at creation: no estimate, no re-pricing. A prepaid checkout's extra cycles count toward the first step.
  - `duration`: step `n + 1` is earned by the first payment made once the subscriber has been active `n * stepDays`. A gap between two payments longer than the reward expiry is a lapse and adds no active time (so a resubscription months later does not unlock the months missed). Steps are **fixed** only. A merchant with prepaid plans needs a reward expiry longer than the prepaid span, as for any progression.
- A **prepaid** charge counts one step per cycle it pays for (a 3-month prepaid charge = 3 steps, unlocked when the charge is paid, each priced on a third of the amount). The 0€ prepaid shipments that follow are not cycles.
- A cycle the merchant earned nothing on (product subtotal after discounts = 0, e.g. a 100% discount) does not count: the plan does not advance, nothing is cancelled.
- Cancelling and resubscribing **continues the count**. A new checkout never opens a second plan when the referee already holds one at that merchant: a resubscription resumes it. Only an identity merge can leave two (see Identity merges); both are kept and both pay.
- The wallet shows the **full plan upfront** with paid / pending on the detail sheet. Fixed steps, and every step of an `amount` or `duration` plan, are exact; the percentage steps of a `cycle` plan are estimated from the checkout payment and shown "≈" until their cycle is paid.
- The **full plan is set aside from the campaign budget at creation** (both parties). The percentage steps of a `cycle` plan are re-priced when their cycle is paid and the budget is trued up by the difference.
- After a cancellation the remainder stays pending. The **reward expiry** is a campaign setting shown to the merchant as "Reward expiry" with the field "Days without a payment" (default 90, 1 to 365). The deadline is the last counted payment plus N days: once it passes, the rewards not paid yet expire and their budget returns. A later payment can re-arm expired rewards while the budget still covers them. A later resubscription resumes from the step reached and sets the remainder aside again if the budget allows.
- A **push notification** goes to each party when a step unlocks.
- **Every recipient a plan pays is paid on step 1.** History, per-user caps and plan lookups key on the `plan_step = 1` row, so publish validation rejects a recipient whose ranges start later.
- A plan lasts **at most 24 steps**, the first payment included.
- Dashboard plan totals include Frak's 20% commission, as for one-off campaigns: it is a billing fee, not a reward recipient.

## In one paragraph

Every Shopify order already reaches our order webhook, renewals included. For a merchant with a connected subscription provider, an order that may be a subscription order is marked pending, and a resolver job asks the provider (Recharge's API) what it is: a checkout, a renewal, a prepaid shipment, or a plain order. Checkouts and renewals become `purchase` interactions carrying a `subscription` block; `interaction_logs` is the cycle ledger (idempotent per order, cancelled on refund). On a checkout, a subscription campaign writes the whole plan as held `asset_logs` rows numbered by `plan_step`, reserving the budget. From then on one idempotent function, `syncPlan`, derives the steps earned from the counted cycles and releases, re-prices, re-holds, extends or re-arms the plan's rows to match. Renewal interactions go through the existing reward cron, which runs `syncPlan` for them instead of evaluating campaigns.

## Storage: no new table

| Table | Change | Holds |
|---|---|---|
| `merchant_webhooks` | `subscription_provider text`, `subscription_credentials text` (encrypted) | Which provider resolves this merchant's orders, and its API token. One row per merchant already, the row that receives its orders. |
| `purchases` | `subscription jsonb`; `ordered_at timestamptz`; index on (`webhook_id`, `external_customer_id`); partial index on `subscription->>'state' = 'pending'` | Resolution state and result per order: `{ state: pending \| resolved \| unresolved, attempts, nextAttemptAt, candidate, reason, currencies, kind, providerSubscriptionIds, chargeIds, cyclesCovered, merchandiseAmount }`. `ordered_at` is when the platform says the order was placed (Shopify `created_at`), filled once; `created_at` stays the receipt time. |
| `asset_logs` | `plan_step integer`; partial unique index on (`interaction_log_id`, `campaign_rule_id`, `recipient_type`, `plan_step`) over live statuses | One row per step and recipient. The plan is the rows sharing an interaction (the checkout) and a campaign: no plan table. The index stops a re-arm from duplicating a step. |
| `interaction_logs` | none (payload gains `subscription`) | The cycle ledger: `{ kind: checkout \| renewal, cyclesCovered, merchandiseAmount, counted, providerSubscriptionIds }`. `external_event_id` makes each order count once; `cancelled_at` removes a refunded cycle. |

The token is encrypted like the Monerium and Instagram tokens (`MoneriumTokenCipher` pattern). No identity-group column is added: plans ride on the existing identity-keyed tables, which the merge already repoints (see Identity merges).

**Counting** (derived, never stored) over the referee's `purchase` interactions at that merchant with `subscription.counted = true`, `cancelled_at IS NULL` and `created_at >= ` the plan's checkout interaction. Across subscriptions on purpose: that is "continue the count". By progression (`orchestration/reward/subscriptionPlan.ts`, `mapSteps`):

- `cycle`: `stepsEarned = min(planLength, Σ cyclesCovered)`.
- `amount`: `1 + floor(paid / stepAmount)`, capped, where `paid` is every counted payment after the first cycle, converted to the reward token (the unit of `stepAmount`, like tier thresholds). No exchange rate defers the sync.
- `duration`: `1 + floor(active / stepDays)`, capped, where `active` sums the gaps between consecutive counted payments that are within the reward expiry, measured at each payment.

## What exists and is reused

- **Hold / release**: `asset_logs.held_at` / `released_at`, `AssetLogRepository.releaseHeld(items, graceMs)` (takes a `ready_at` per row, so a released step still waits for the campaign lockup) and `reholdReleased(ids)`, built for Frak Game missions. A held row shows as `locked` in the wallet, with `waitsOnFriend`. Note: `releaseHeld` only touches rows whose `expiresAt` is still in the future.
- **Expiry returns budget**: `RewardLifecycleOrchestrator` expires pending rows past `expires_at` and calls `restoreBudgetsBatch`. The reward expiry deadline is the held rows' `expires_at`, pushed forward on each counted cycle.
- **Refunds**: a refunded Shopify order already calls `cancelForRefund`, which cancels its interaction by external id.
- **Deferral**: `BatchRewardOrchestrator` already leaves an interaction unprocessed for a later run (`deferForUnpriceableReward`); a pending subscription resolution uses the same path.
- **Notifications**: the `notification` event and `NotificationOrchestrator` templates (`reward_pending`, `reward_settled`).
- **Attribution of the checkout**: it goes through Shopify's checkout, so the pixel claim or `_frak-client-id` links it as today.

## Step 0: dev-store spike (before any code)

One Shopify dev store with Recharge (Shopify Checkout Integration) and the dev Frak app. Run a monthly subscription with two renewals, a prepaid 3-month subscription, a renewal at 100% discount, a refund, a cancellation and a resubscription. Save every payload as fixtures.

1. **Does `_frak-client-id` reach renewal orders?** If it does, every renewal of a referred subscriber is already rewarded today as a purchase. Then ship the renewal guard (below) as a standalone fix first, and check production for merchants on Recharge.
2. Renewal orders in our webhook: `source_name`, `line_items[].selling_plan_id` (Shopify says it can be `null` on renewals), `rc_*` note attributes, customer id.
3. Recharge lookup: does `GET /orders?external_order_ids=<shopify ids>&include=subscriptions` find the orders, where do the inline subscriptions sit in the answer, and how long after the Shopify webhook? Which fields give the product subtotal after discounts, and the prepaid ratio (`charge_interval_frequency / order_interval_frequency` on the subscription)?
4. Do refunds made in Recharge reach the Shopify order (so our existing refund path sees them)?
5. Which order webhook field carries the selling plan: `line_items[].selling_plan_id` or `selling_plan_allocation`?
6. Is Recharge `subtotal_price` the product subtotal after discounts, and does it include one-off add-ons on renewal orders?
7. How long can Recharge take to know a Shopify order? A lookup that finds nothing retries with backoff for 24 h. That policy is fixed for the first run (decision of 2026-12-14); the lag data only tells whether it needs revisiting.
8. Which signals does a real order carry, and when: Recharge tags (Recharge documents that they can lag 30 minutes or more), `rc_*` note attributes, `selling_plan_allocation`. How often does a subscription checkout carry no signal at all on its first delivery?
9. `GET /token_information`: the exact shape around `scopes`. `GET /orders?charge_id=`: does it list every order of a prepaid charge, and is the earliest `processed_at` the order that paid?

## Resolving subscription orders

`SubscriptionResolver` interface, one implementation per provider: `resolveBatch(orders, token, scope)` answers every order of one merchant in one lookup. Each answer is `resolved` (`{ kind: "none" | "checkout" | "renewal" | "prepaid_shipment", providerSubscriptionIds, chargeIds, cyclesCovered, merchandiseAmount }`), `unknown` (the provider does not know the order yet), `incomplete` (it answered without what the classification needs) or `currency_mismatch`.

**Candidates** (`subscriptionSignals.ts`, only while the merchant's provider is tracked). A candidate's purchase is stored with `subscription.state = pending` and a `candidate` strength. Every other order is untouched.

| Strength | Signals | If the provider never answers |
|---|---|---|
| `possible_renewal` (strong) | `source_name` is `subscription_contract` or starts with `subscription_contract_`; the Recharge tag `Subscription Recurring Order`; any `rc_*` note attribute; the Shopify customer already has a resolved subscription order at this merchant | No reward |
| `selling_plan` (weak) | a line with a `selling_plan_id` or a `selling_plan_allocation`; the tags `Subscription`, `Subscription First Order`, `Prepaid` | Paid as a plain purchase |

The signal set is deliberately wide and unverified on real payloads (`TODO(spike)`): an order with no signal is never sent to the provider. A signal value of an unexpected type counts as no signal, so an odd payload never blocks an order.

**A signal that arrives on a later delivery.** The purchase row owns the state: a later delivery fills a missing `subscription`, and a strong signal raises a pending `selling_plan` to `possible_renewal` without touching attempts or backoff. A settled row is never rewritten. The webhook only stores the signal; two readers make the order's interaction follow it.

- **The reward job** re-reads the interaction's block and its purchase's `subscription` under the interaction's row lock, right before it pays (`BatchRewardOrchestrator.hasSubscriptionMoved`). A state the evaluation did not see is written onto the interaction (pending block, dated at the order) and nothing is paid: a signal that lands during an evaluation wins. This also covers a claim that created a plain interaction from an order it read before the signal.
- **The resolver** applies the provider's answer. An interaction already processed as a plain purchase is reopened when it earned nothing (no `asset_logs` row), so the checkout still opens its plan. When it earned a reward, the order keeps it and the purchase is settled `unresolved` with reason `rewarded_as_purchase`: a plan on top would pay it twice. A `none` answer leaves it a plain purchase. The resolver writes the interaction, then the purchase, then the interaction again: the first write keeps a crash from leaving a settled order with a waiting interaction, and the last one undoes a reward job that read the order as still pending between the two.

**Interactions stay where they are**: the claim and cart-attribute paths run as today, and `PurchaseInteractionCreator` copies `subscription` from the purchase into the payload. `BatchRewardOrchestrator` defers any interaction whose subscription is still pending.

**Resolver job** (`jobs/subscriptionResolution.ts`, every minute, advisory lock): takes due pending purchases, calls the resolver, retries with backoff (1 min → 2 h), and marks them `unresolved` with a `reason` once they are given up: after 24 h when a working provider keeps answering "unknown", after 7 days on every other path (see Outage grace). Each give-up logs `Subscription order given up`; each run logs `Subscription resolution run completed` with its counts. The reasons and what to do about each are in the runbook.

**Only orders that can earn are resolved.** For a merchant whose orders are nearly all subscription orders, asking the provider about every one would spend the token's rate limit on customers nobody referred. So:

- The due query only returns pending orders linked to an identity (they have an interaction a campaign may reward) or placed by a customer who already has a linked subscription order (`PurchaseRepository.findDueSubscriptionResolutions`).
- The orchestrator asks the provider about a linked order straight away; an unlinked one only if one of the customer's identities holds a plan at the merchant (`canEarn`). Otherwise it is postponed with the same backoff, never asked, and given up after the 7-day grace window (a renewal in a backlog waits for the plan of its checkout, which the reward cron creates after the checkout resolves).
- Pending orders that never got linked are marked `unresolved` in one update at the start of each run (`dropUnclaimedSubscriptions`), without a provider call: after 24 h for a merchant with a working connection, after 7 days for one whose connection is down or disconnected, so a late SDK claim can still reach the order.

Then, by result:

| Result | Effect |
|---|---|
| `none` | The order is a plain purchase; its interaction, if any, proceeds as one. |
| `unresolved` | An order that only waited on a selling plan proceeds as a plain purchase. One that may be a renewal (renewal source, provider note, known subscriber) closes its interaction with no reward, including when it is claimed late: under-rewarding is the safe direction. |
| `checkout` | Interaction proceeds with `subscription.kind = checkout`. |
| `renewal` | If an interaction exists (cart attribute carried over), its payload becomes `kind = renewal`. Otherwise one is created for the subscriber: identity from the purchase of the same provider subscription id, else the latest linked subscription order of the same Shopify customer at this merchant. `counted = merchandiseAmount > 0`. |
| `prepaid_shipment` | Any interaction is closed with no reward and `counted = false`. |

Each update emits `newInteraction`.

**Renewal guard**: renewals must never be rewarded as purchases. For connected merchants, the deferral above does this. For every Shopify merchant, connected or not, the sync guard skips the claim/cart-attribute path when `source_name` is `subscription_contract` or starts with `subscription_contract_` (Shopify suffixes the value per flow, e.g. `subscription_contract_checkout_one`): the one signal certain enough to run without a provider. Tags and `rc_*` notes only make the order a candidate. Consequence, accepted on 2026-12-14: a merchant that was paid purchase rewards on such renewals stops being paid them.

### Recharge resolver (v1)

- **Connection**: in the Shopify app, the merchant pastes a Recharge API token (`read_orders`, `read_subscriptions`). The backend reads `GET /token_information` once and requires both scopes (this proves the scopes, not that the token belongs to this shop: the runbook has the check), then stores it encrypted with `subscription_provider = recharge`. Disconnecting clears the token and keeps the provider: the credentials become `{ v: 1, disconnectedAt }`, which the status reports as no provider (see Outage grace). The Recharge Technology Partner OAuth replaces the pasted token later; apply now, acceptance takes time.
- **Lookup**: one batch per merchant per run. `GET /orders?external_order_ids=<up to 100 ids>&include=subscriptions&limit=250` follows `next_cursor` (a cursor request carries only `cursor` and `limit`; at most 4 pages) and keeps only orders whose `external_order_id.ecommerce` is an asked id, so a filter Recharge ignores never hands back another order. A lookup cut short by the page budget or the run deadline returns no partial answer: the merchant's orders wait one minute, no attempt spent. A Shopify order split in several Recharge orders merges: subscription and charge ids joined, amounts summed, strongest kind wins (checkout, renewal, prepaid shipment), longest prepaid span across every subscription of the order. Each order gives `type` (`checkout` / `recurring`), `is_prepaid`, line items with `purchase_item_type` and `purchase_item_id` (subscription id), and the amounts; the inline subscriptions give the intervals for `cyclesCovered`. Not found yet: `unknown`.
- **Fail closed.** An order without a usable `type`, `line_items`, `subtotal_price` (a present `0.00` is valid), with a line the code cannot read, or a prepaid order without readable intervals, is `incomplete`: retried for 7 days, never guessed as a plain order, one cycle or a zero amount. A Recharge `currency` that is missing or differs from the order's holds the order (`reason: currency_mismatch`, both currencies stored): it stays pending outside every queue until an operator releases it (runbook).
- **Prepaid charge.** A `recurring` prepaid order whose charge is not counted yet lists the charge's orders (`GET /orders?charge_id=`): the one with the earliest `processed_at` paid the charge and counts its cycles; the others are shipments (0 cycles). A missing or tied timestamp, or the order absent from the listing, is `incomplete`. The rule is unverified (`TODO(spike)`); the first brand sells no prepaid subscription.
- **Rate limit**: Recharge leaks 2 calls per second from a 40-call bucket per token (4/s on Scale and Plus). `RechargeClient` spaces calls on one token by 500 ms, and a 429 comes back as `rate_limited` with Recharge's `Retry-After` (seconds or an HTTP date, honoured in full; 2 s when absent, which is the documented case). The resolver raises `SubscriptionRateLimitError`; the job counts the order as `throttled` and pushes it, with that merchant's other due orders of the batch, past `Retry-After` without spending an attempt. A batch also caps the orders it takes per merchant, and fewer for a merchant with a large backlog, so one backlog cannot fill every run or spend the token's request rate.
- **Failure handling** in the job: an order is marked `resolved` only once its interaction is written; an unexpected error goes through the normal retry and the 7-day give-up; a rejected token skips that merchant's remaining orders for the run (they are pushed 15 minutes, no attempt spent), and an unreachable Recharge does the same with a one-minute push, and a merchant whose stored token already failed is not called at all until it reconnects; a run stops after about 45 s so the advisory lock is never held for minutes. Writing `lastError` is conditional on the stored credentials being unchanged, so it cannot undo a reconnect made during the run.
- No Recharge webhooks: payments come in as Shopify orders, refunds through the Shopify order, and cancellations need no event since the reward expiry handles them. No endpoint, no signature check, no health job. Reconsidered on 2026-11-26 for the prospect above and kept: with lazy resolution the lookup volume is small, and webhooks would cost a second secret (the token's API Client Secret signs them), an endpoint and a re-registration job (Recharge deletes a webhook after 20 failed deliveries). Candidates for later: `charge/refunded` if refunds made in Recharge do not reach the Shopify order (Step 0.4), `charge/upcoming` for a pre-renewal nudge to the referee, lifecycle events for churn stats.
- Errors (revoked token, 401) are kept on the merchant webhook row and shown in the Shopify app card.

### Later resolvers

- **Other Shopify subscription apps** (Skio, Loop, Appstle, Shopify Subscriptions): each needs its own API or webhooks. A Shopify subscription contract and its billing attempts are readable only by the app that created them, so order fields alone cannot tell a prepaid charge or its cycles. `selling_plan_id` → checkout and the renewal `source_name` → renewal cover pay-per-delivery only.
- **Custom webhook**: optional `subscription { kind, id, cyclesCovered }` block on `CustomWebhookDto`, for WooCommerce Subscriptions, PrestaShop and headless merchants. Resolved on receipt, no job.

## Outage grace

A merchant whose Recharge connection is down (token rejected, disconnected, Recharge unreachable) must not lose the orders received meanwhile: they stay pending, and a reconnect counts them. The window is `OUTAGE_GRACE_MS` = 7 days.

- **Give-up windows** (`retryOrGiveUp(..., { window })`). 24 h (`GIVE_UP_AFTER_MS`) only when a working provider answers "unknown". 7 days for every other path: connection down or disconnected, throttled (a 429 on a 3-day-old order defers it), an `incomplete` answer, resolver error, unexpected failure, `canEarn` false, a confirmed renewal without a known subscriber. One exception never gives up: a currency hold stays pending until an operator releases it. When a webhook is blocked, one write pushes all its due pending orders back without spending an attempt (`deferDueSubscriptions`), so a down merchant's backlog cannot fill the batch or be rewritten every minute: `AUTH_ERROR_RECHECK_MS` (15 min) for a rejected token or a disconnect, one minute (`BACKOFF_BASE_MS`) for a provider outage or a failed connection check, which may be a blip. Orders older than the window stay due and are given up one by one. While disconnected or down, selling-plan-only checkouts also wait (and get their plain-purchase reward only after the window), so a reconnect can still turn them into plans.
- **Soft disconnect, no schema change.** `disconnect()` keeps `subscription_provider` and writes `{ v: 1, disconnectedAt }` in place of the token. The resolver gets no provider from it (`resolveProvider` returns `null`), and `statusOf` reports `provider: null` plus `disconnectedAt`, so the Shopify card and the goal lock behave as for a merchant that never connected. The merchant detail reads `statusOf(...).provider`, never the raw column. `connect()` overwrites the stub. A second disconnect keeps the first time.
- **Tracking window.** `isTracking(webhook, now)`: a provider with a token, or a stub younger than 7 days. The Shopify webhook only marks orders pending while tracked, so orders received during the window get their candidate as usual (including the `subscription_contract` renewals, which skip attribution). After 7 days a merchant that left is untracked again.
- **Wake on recovery.** `PurchaseRepository.resetPendingBackoff(webhookId)` clears `nextAttemptAt` of the webhook's pending orders; `connect()` and a successful `recheckAuthError` call it, so a recovered backlog does not wait up to 2 h.
- **Backlog drain.** Oldest first, at most half a batch per webhook, and at most 10 (`BACKLOG_PER_WEBHOOK`) once a webhook has more than 50 due orders (`BACKLOG_THRESHOLD`), so a reconnect leaves most of the token's request rate to the merchant's own Recharge apps; each lookup goes through the existing throttle and 429 block. After a checkout resolves, the run forgets its memoised linked orders and plan check for that customer, but an unlinked renewal still waits for the plan the reward cron creates from that checkout, and is retried about a minute later. Idempotency is unchanged: `createIdempotent`, `hasCountedCharge`, the claim race re-check.
- **Reward cron.** `findUnprocessedForRewards` skips interactions whose `payload.subscription.state` is `pending`: they used to be deferred every tick and, ordered by age, filled the 100-row window of the whole platform. Resolution already emits `newInteraction`.
- **`paidAt`.** A subscription interaction is dated at its order: `purchases.ordered_at` (Shopify `created_at`), else the receipt time. That holds for a renewal created at resolution time and for a plain interaction held by a late signal, so `findCountedCycles` (ordered by interaction `created_at`) keeps the cycle order and the duration and inactivity maths of the real payments. Time-of-day campaign conditions read the same date. A subscription order's checkout interaction is dated at its order on the late-claim and claim-first paths too (`PurchaseInteractionCreator` backdates only orders carrying a `subscription` block), so a checkout claimed late never sorts after a renewal backdated to a later order.
- **Status API.** `GET /merchant/:id/subscriptions` adds `disconnectedAt`, `graceDays` (7), `pendingOrders` (pending orders a resolution can still turn into rewards) and `oldestPendingAt`. `subscriptionStatus` on the merchant detail stays `connected | rejected | null`. The dashboard banner (rejected only) says how many orders will be counted; the Recharge card shows the reconnect deadline after a disconnect and the orders waiting.
- **Not recoverable.** Orders older than the window, or given up before this shipped, are not reopened: a `selling_plan`-only order may already have been paid as a plain purchase, so reopening could pay twice.
- **Risks.** Per-process probe timestamps stay in memory. `canEarn`-false orders linger 7 days instead of 24 h (cheap skipped rows). The `createdAt` backdating touches reward ordering code. A selling-plan checkout during an outage waits up to 7 days for its plain-purchase reward.

## Reward engine

- **Rule**: `subscription?: { inactivityDays, stepBy, stepAmount, stepDays }` on `CampaignRuleDefinition` (inactivity default 90, `stepBy` default `cycle`). When set, the campaign only matches checkouts (`purchase.subscription.kind = checkout`, implicit), and every reward definition carries a step range.
- **Reward**: optional `cycles?: { from, to }` on the three existing reward definitions (1 ≤ from ≤ to ≤ 24): plan steps, one per cycle on a `cycle` plan. "10 then 5 for 4 renewals" for the referrer is a fixed `10` on `{1,1}` and a fixed `5` on `{2,5}`; a percentage works the same way. Publish validation (`subscriptionRuleValidation.ts`): ranges required on a subscription campaign, forbidden otherwise, no overlap per recipient, no tiered reward, every paid recipient paid from step 1, one reward token for the whole plan, no `chaining`; `stepAmount` > 0 on `amount` and only there, `stepDays` 1..365 on `duration` and only there; a range reaching step 2 or later is fixed or percentage on `amount`, fixed on `duration`.
- **Context**: `PurchaseContext.subscription = { kind, cyclesCovered }` (built by `InteractionContextBuilder`), and `isSubscription` for regular campaigns that want to exclude subscription checkouts.
- **Plan creation** (checkout interaction, subscription campaign matched, the referee has no plan at this merchant, under an advisory lock on merchant + referee): `RewardCalculator.calculatePlan` prices every step of every definition. Step 1, and every step of a `cycle` plan, is priced on the checkout's per-cycle amount (`merchandiseAmount / cyclesCovered`), exact for step 1 and an estimate for later percentage cycle steps. A later `amount` step is priced on `stepAmount` (already in reward-token units, no FX), a later `duration` step at its fixed amount. `RuleEngineService.consumeBudget` reserves the sum, unchanged. `BatchRewardOrchestrator` inserts one held row per step and recipient (`plan_step`, `expires_at = checkout + inactivityDays`) in its existing transaction, then calls `syncPlan` after commit.
- **Resubscription checkout** (plan exists): no evaluation; it counts as a cycle and runs `syncPlan`.
- **Renewal interaction**: no evaluation; `syncPlan`, then marked processed. Regular campaigns never see renewals.
- **Caps**: `countByCampaignsAndUserAsReferee` / `countByMerchantAndUserAsReferee` count rows, so a 5-step plan would count 5. Count `plan_step IS NULL OR plan_step = 1`.
- **Frak referral policy** (`resolveFrakReferralRewards`): plan rows skip the welcome-bonus redirect in v1.

## `syncPlan`: the one reconciler

`orchestration/reward/SubscriptionPlanOrchestrator.syncPlan(merchantId, refereeIdentityGroupId)`, idempotent, one transaction, `FOR UPDATE` on the plan's rows:

1. List the counted, uncancelled cycles since the anchor, in order, and map each step to the cycle that earns it under the plan's progression (see Counting; `amount` converts the payments after the first one to the reward token, before the transaction opens). `earned` = the number of steps mapped.
2. **Take back** (`reholdReleased`) the released, unsettled rows that mapping does not give as released. Each released row records the cycle it was released for (`asset_logs.plan_cycle_id`). A row whose step is now earned by another cycle is held again, so steps 3 and 4 price and release it for that cycle: this covers the refund of a renewal that is not the latest, and an earlier renewal resolved after a later one. On a refund sync, the rows whose step the refunded cycle earned are held again too: the steps between `earned` without that cycle and `earned` with it, both counted at today's rates, so a rate move cannot re-lock a step of another cycle. A settled step stays paid, on the cycle it was paid for, as with purchase refunds today.
3. **Re-price** (`cycle` plans only) each held step that is earned and comes from a percentage definition: recompute it on its cycle's per-cycle amount (definition looked up by campaign, recipient and step), priced before the transaction opens. If it rises, `consumeBudget` the difference, and keep the reserved amount if the budget is short. If it falls, restore the difference. FX unavailable → the interaction is deferred, as purchases are today. A refund sync prices nothing: an earned percentage step stays held, `syncPlan` answers `unreleased`, and `cancelForRefund` reopens the plan's checkout so the reward job's next sync prices and releases it. A refund delivered again finds the step still held and answers `unreleased` again, so a crash before the reopen is repaired by the redelivery.
4. **Release** held rows with `plan_step ≤ earned` (`releaseHeld`, `ready_at = cycle paid at + campaign lockup`, `plan_cycle_id` = that cycle).
5. **Extend** held rows: `expires_at = last counted cycle + inactivityDays`, whether or not that cycle earned a step (an `amount` or `duration` plan can be paid without earning).
6. **Re-arm**: steps that exist only as `expired` rows, when the latest counted cycle moves their deadline (a renewal paid in time but synced after the expiry job counts), get fresh held rows with their budget consumed; if the budget is short, skip and log, and the next cycle retries.
7. After commit, emit `reward_step_unlocked` for the rows step 4 released for the first time; a row released again for another cycle is not announced twice.

Budget changes are summed per campaign and reserved once, inside the sync's transaction, so a rollback returns them. Called from: plan creation, renewal and resubscription interactions (reward cron), and `cancelForRefund` when the cancelled interaction carries a `subscription` block. The checkout that opens a plan is marked processed only after its first sync released step 1: a sync that defers or fails, or a process that dies in between, leaves it open, and the reward job's plan-holder path syncs it again. A refund whose resync fails or defers fails the webhook, and a replayed refund runs the resync again.

A campaign that is no longer active (paused, archived, past its end) keeps releasing the steps it already reserved but spends nothing new: no re-arm, no re-price upward; a re-price downward still restores budget.

## Identity merges

A plan is the rows sharing one checkout interaction and one campaign; a referee group can hold several at a merchant. `syncPlan` locks every plan row of the group and reconciles each plan on its own: cycles counted from its own checkout, its own campaign, expiry, re-arm and re-price. Two plans of one recipient unlock in a single push.

`IdentityMergeService` moves the loser's `purchases`, `interaction_logs` (checkouts and cycles) and `asset_logs` (the recipient column, so referee and referrer rows alike) to the anchor in its own transaction, so nothing stays on the dissolved group. A plan is found through its checkout's group, so it follows the move.

In that same transaction the anchor's processed plan checkouts are reopened (`processed_at = NULL`) when any interaction moved, and the reward cron is woken after commit. The cron treats a reopened checkout as a cycle of a plan holder (never a new purchase) and runs `syncPlan` for the merged group: each plan counts the cycles of both sides from its own checkout. Reopening is durable, so a crash between merge and sync loses nothing.

Races: a sync that read the pre-merge group finds no rows for it and does nothing. The cron closes a cycle only while it is still in the group it synced, and a refund resync re-reads the cycle's group, so a merge landing in between leaves the work to the next run. A checkout evaluated against the dissolved group fails its insert on the group's foreign key and is retried against the anchor, where it counts as a cycle.

Time-windowed budgets: a plan reserves all its steps in the window current at creation, and what is given back later (expiry, refund, re-price) is subtracted only from the window that reserved it: an amount whose reward was created before the running window started is not handed back to that window (`processBudgetRestore`), for subscription and one-off rewards alike. Publishing therefore requires every window of the budget to hold one whole plan: fixed steps, the later percentage steps of an `amount` plan at their exact value (`stepAmount` × percent, with min, max and rounding, the same function plan creation uses: `subscriptionStepPricing.ts`), and payment-priced percentage steps at their cap, or zero when uncapped.

## Notifications

New `reward_step_unlocked` event type and `NotificationOrchestrator` template, batched per recipient per sync: the same message for the referrer and the referee, as shipped in `NotificationOrchestrator.ts` (`stepUnlockedMessage`): title "Reward unlocked!", body "+€5 unlocked at {merchant}" (French: « Récompense débloquée ! », « Vous avez débloqué 5 € chez {merchant}. »), with a generic body when no amount is known. It says nothing about the friend, so it never hints at a cancellation. An earlier draft had a referrer-specific body ("Your friend is still subscribed"); it was dropped because it was not true in every progression. Plan creation keeps `reward_pending`, counted per plan rather than per row (5 rows ≠ "5 rewards").

## Business dashboard

- **Goal**: a **Subscriptions** goal under Sales. Without a connected provider (exposed on the merchant read endpoint) it stays visible but disabled, with a hint: "Subscriptions work with Recharge on Shopify stores for now. Connect Recharge in the “Connections” tab of your store to use this goal." Sales no longer mentions subscriptions. The backend enforces it: publishing or resuming a subscription campaign without a connected provider answers 409 `SUBSCRIPTION_PROVIDER_REQUIRED`. The demo store is Recharge-connected (`mock/merchants.json`, and `useSubscriptionStatus` answers `recharge` in demo mode), so the goal step shows four cards there.
- **Reward step** of a subscription campaign: a **Reward progression** card (each renewal / amount paid / time subscribed, with the amount or days per reward), then the model: fixed or percentage, tiered disabled. A progression greys out the models it cannot price (`allowedModels`): `duration` keeps fixed only.
- **Periods**: the plan is a list of periods chained from step 1; each starts where the previous one ends and the last one's end is the plan length (24 at most). By default there is one period covering the whole plan ("All payments"); "Add a period" splits it, like adding a tier. Each period card reuses the one-shot reward component (`CpaSplit`: "Cost per reward", Frak 20% commission bar, 80/20 recommendation, ambassador/referee split). A period can pay nothing, except the first and the last; the first period must pay everyone the plan pays later. Each period writes one ranged definition per paid side; reading a stored plan cuts periods wherever either side's reward changes, and a shape the periods cannot express (tiers, mixed models, overlaps, caps) loads read-only.
- **Card names** follow the progression: "Payments 2 to 5" for `cycle`, "Rewards 2 to 5" for `amount` and `duration`, with a caption saying when each step unlocks ("Renewal 3", "Day 60", "40 € paid").
- **Totals**: per side, Frak commission and "Cost per subscriber"; "≈" only on a `cycle` plan's percentages. An `amount` plan's percentage reads "10% + 3€": the first payment's share, then the later steps in money.
- **Budget step**: says the rewards of the whole plan are set aside from the budget for each new subscriber, and that rewards that expire before they are paid go back to it (`subscriptionReserve`). A plan with an uncapped percentage priced on a future payment warns that its cost is not part of what is set aside; the exact percentage steps of an `amount` plan are counted.
- **Recharge connection** ("Connections" tab of the store, `merchantEdit.tabs.integration`): connect, replace or disconnect the token. While the token is rejected a banner on every merchant page says how many orders of the last 7 days will be counted once it works again; after a disconnect the card says until when a reconnect still counts the orders received meanwhile.
- **Regular sales campaigns**: an "Exclude subscription orders" toggle (`purchase.isSubscription neq true`).
- **Validation step and details sheet** name the rewarded action "Subscription started" (the first payment of a Recharge subscription), not the order trigger the rule stores, and list the progression with the plan end, each period with its split and when it unlocks ("First payment → Renewal 2"), "Cost per subscriber" and the reward expiry ("N days without a payment"). The minimum amount reads "Minimum first payment" and the payout delay "after each payment", since a plan checks its conditions on the checkout only and holds each released reward for the lockup from its own payment. The details sheet's trigger card adds the payments counted (over 0, refunds excluded). Stats: live plans, "Rewards paid", "Set aside" vs "Paid". The demo store has a live plan, `camp_009`.

## Shopify app

A "Subscriptions" card in settings: pick Recharge, paste the token, see the status and last error, disconnect. Optional, so not in the onboarding wizard (`utils/onboarding.ts`). The token goes straight to the backend; the Shopify app stores nothing.

## Wallet

- **History**: `RewardHistoryOrchestrator` collapses a plan's rows (same interaction, campaign and recipient, `plan_step` set) into one item: `amount` = plan total, and a new optional `plan`: `{ stepBy, stepDays?, stepsEarned, stepsTotal, paidAmount, pendingAmount, estimated, steps: [{ step, amount, estimated, status, availableAt?, settledAt? }] }`; the item's status follows the next step still to earn: `locked` while any step is upcoming, settled once none is left and one was earned. Paid = settled; pending = everything else still live.
- **Detail sheet** (`RewardDetailModal`): the total (with "≈" if estimated), paid / pending, then the steps: paid, unlocking on a date, upcoming, expired. The plan carries `stepBy` (and `stepDays`): a `cycle` plan counts "payments" and an upcoming step reads "unlocks at the next renewal"; the others count "rewards", an upcoming `amount` step reads "unlocks as the subscription continues" and a `duration` one "unlocks after N days of subscription". **Privacy**: the referrer is never told their friend cancelled (`planWording.test.ts` checks every upcoming wording).
- **Unpaid total** (`getUnpaidTotal`): includes the upcoming steps of a plan (decision of 2026-12-14). The merchant reward summary still leaves them out.
- i18n in `packages/wallet-shared/src/i18n/locales/`, then `bun run i18n:types`.

## SDK and estimated rewards

- `EstimatedRewardItem` gets an optional `subscription` block: `steps`, the rewards by step range (`{ from, to, referrer?, referee? }`, cut wherever either side changes, step 1 always on its own), plus `stepBy`. An `amount` step's percentage is sent as its fixed amount, so ranking and "up to 30 €" stay exact. `selectBestReward` ranks a plan by its whole value and flags it as an upper bound (`upTo`); the "up to" wording is localized by the SDK components and the wallet sharing card. Mirror it in `sdk/core` (`rewards/subscription.ts`, types) and regenerate `user-openapi.json`.
- The native SDKs (1.0.0, semver) decode this payload: confirm they ignore an unknown field before shipping, or leave subscription campaigns out of `best` for native callers.

## The advertised reward follows the product

A subscription campaign is a purchase campaign, so without a hint a page selling a one-time product can advertise "up to 30 €" from a plan its order can never earn. `rewardKind?: "subscription" | "purchase"` (`selectDisplayCampaign` / `selectBestReward` option in `sdk/core`) says what the order behind a surface is:

- **`"purchase"`** (one-time-only product): subscription campaigns are never selected.
- **`"subscription"`** (subscription-only product): the order can earn what a plan pays, plus whatever regular campaign the backend also evaluates on that checkout. `RuleEngineService.evaluateRules` runs every active campaign of the merchant on the checkout; a campaign without `rule.subscription` matches unless its conditions carry `purchase.isSubscription neq true` (the "Exclude subscription orders" toggle), and only a second *plan* is skipped (`planStarted`). So the rule is: subscription campaigns first, then the purchase campaigns that do not exclude subscription orders; nothing else is ever advertised. The figure shown is the winner's, not the sum of both.
- **unset** (no product context, or a product offering both a one-time and a subscription purchase): the best of every campaign, as before.

Inside the existing ranking the order is: live before upcoming, then a campaign matching the products in view, then (for `"subscription"`) a plan over a regular campaign, then value. An expired plan never blocks the fallback. A campaign of another interaction (`referral`, `custom.*`) is not an order reward and is left to `targetInteraction`. The exclusion is read from AND-ed conditions only (`excludesSubscriptionOrders`): inside an `any` or `none` group it would not be required, so it does not count.

Where the kind comes from, in order of precedence:

1. The placement's `rewardKind` (business dashboard, Customize, shown once a subscription provider is connected; stored in the placement's `sdkConfig` JSON, no column). "All rewards" stores nothing and defers to the next source.
2. The `reward-kind` attribute / `rewardKind` prop on `<frak-button-share>`, `<frak-button-wallet>`, `<frak-banner>`, `<frak-post-purchase>` and `<frak-ambassador>`. The Shopify theme blocks set it from the product (`requires_selling_plan` → subscription, no selling plan group → purchase, both → no attribute) unless the block setting forces one; WordPress and PrestaShop pass an explicit `reward_kind`.

The surface that opens the sharing page sends the resolved kind (`metadata.rewardKind`, `?rewardKind=` on the standalone `/sharing`), the sharing page forwards it to `/install`, and the listener resolves it again (placement first), so the button, the sharing page, the install page and the modal rank the same campaigns. `<frak-post-purchase>` cannot read the order itself (its `products` carry no selling plan), so it takes the prop.

Not covered: the `estimated-rewards` endpoint the native SDKs call takes no `rewardKind`, and the Shopify checkout extension does not read selling plans from its cart lines.

## Analytics

`productEvents`: `subscription_order_resolved` (kind, provider), `subscription_plan_created`, `subscription_step_unlocked`, `subscription_step_repriced` (delta), `subscription_plan_expired`, `subscription_plan_rearmed`.

## Tests

- `syncPlan`: monthly, prepaid, 0€ cycle, refund before and after settlement, cancel then resubscribe, expiry then resubscribe with and without budget, re-pricing up / down / budget short, concurrent syncs.
- Resolver job: each result kind, retry and give-up, an interaction created before resolution, renewal identity by subscription id then customer id. Recharge resolver against the spike fixtures.
- Publish validation of cycle ranges; `RewardCalculator` on ranged definitions; caps counting step 1 only.
- History grouping; `RewardDetailModal` states; wizard round-trip of periods for each model, period validation, plan totals, the Subscriptions goal lock.

## Sequencing

1. Spike. If renewals carry `_frak-client-id`: renewal guard as a standalone fix.
2. Columns migration (DB team), `SubscriptionResolver` + Recharge, resolver job, Shopify app card. Resolution only, no reward: watch real orders on the dev store.
3. Engine: ranged rewards, plan creation, `syncPlan`, re-pricing, caps fix, step notifications.
4. Business wizard and details sheet.
5. Wallet history and detail sheet; SDK estimated reward.
6. One pilot merchant.

## Open before release

- **Production migration.** The dev and local migrations are written (one per environment for the whole branch). The production one is generated on `dev` right before the release PR (`bun -F @frak-labs/bootstrap db:generate:prod`), as for every schema change. Production measured on 2026-12-14: 59,826 purchases, 80 MB in all, so the three indexes build in a plain migration. It covers:
  - `merchant_webhooks`: `subscription_provider text`, `subscription_credentials text`.
  - `purchases`: `subscription jsonb`; `ordered_at timestamptz`; index `purchases_webhook_customer_idx` on (`webhook_id`, `external_customer_id`); partial index `purchases_subscription_pending_idx` on `created_at` where `subscription->>'state' = 'pending'`.
  - `asset_logs`: `plan_step integer`; `plan_cycle_id uuid` (the cycle a released step is released for, no foreign key); partial unique index `asset_logs_plan_step_live_idx` on (`interaction_log_id`, `campaign_rule_id`, `recipient_type`, `plan_step`) over live statuses.
  - Optional, see Open questions: a timestamp column or expression index for the due-resolution query, and a partial index serving `findCountedCycles`.
- **Step 0 (the dev-store spike) is still open.** No code path has met a real Recharge answer. Every response rule that the docs do not state carries a `TODO(spike)` and fails closed (the order waits and is retried, never guessed): the signal set, the batched `external_order_ids` lookup, where the inline subscriptions sit, the `token_information` wrapper, the prepaid ratio, the prepaid charging-order rule, and whether Recharge's `currency` is the shop or the presentment currency. A Shopify Markets store may see its orders held until that last one is known.
- **No test runs against a real Postgres.** Repository tests assert the generated SQL; row locks, `FOR UPDATE` ordering and the partial unique index are exercised only by running the system.

## Decisions of 2026-12-14

Taken by the owner after the end-to-end review, for a first run with one brand (Shopify with Recharge, pay-per-delivery, EUR, no native app):

- The feature is open to every merchant: no allowlist, no flag.
- Every Shopify merchant's renewal orders skip attribution (Renewal guard above), with its consequence.
- Wide signals, to refine after the spike; no provider check for an order with no signal.
- Refunding a plan's first order cancels every reward of that plan that is still locked, including steps later renewals earned.
- The wallet's unpaid total includes upcoming steps.
- Every reward option stays available for the first campaign (fixed, percentage, every progression).
- A budget counts rewards only, as for one-off campaigns: the dashboard's plan notice compares the plan's rewards with the budget, without Frak's commission. The budget step keeps its 80/20 rewards and commission bar for every campaign type, and its subscription text does not mention the commission.
- An `amount` plan converting its payment history at today's rate is accepted: not an issue.
- Budget reserved before the insert transaction, and budget returned after expiry in a second write, are accepted for the first run: both fail towards paying less.
- The native SDK's `campaigns()` listing plans unmarked is left as is: the first brand has no native app.

## Known limits, deferred

Each was traced in the review and left for after the first run, some by an explicit owner decision (Decisions of 2026-12-14). None is reachable without the condition in its second column; the runbook has the query that detects each and its repair.

| Limit | Needs | Effect |
|---|---|---|
| An `amount` plan converts the whole payment history at today's rate (accepted by the owner) | A reward token not pegged to the order currency | A rate move can shift which payment earned a step |
| A step already paid out stays on the payment it was paid for | An earlier renewal resolved after a later one, once the later one's step settled | The next step is priced on the later payment too: one step can be paid on the higher of two payments |
| Budget is reserved per campaign before the insert transaction; expiry returns budget in a second write (accepted by the owner) | An error or a crash between the two | Budget stays used; no payout is wrong. Repair: lower `budget_used` by hand |
| A windowed budget dates what a row gives back by the row's creation | A row re-priced upwards in a later window, then lowered, refunded or expired in that window | The rise stays used until the window resets; no payout is wrong |
| A reward reserved as one window ends and stored as the next has started counts in the new window | A reservation and its insert on either side of a window's first reservation, then a refund or expiry inside that window | That window can pay that one reward's amount above its cap |
| A plan sync that keeps deferring keeps its checkout open | A price that stays unavailable | The checkout is retried on every reward run, oldest first, like any deferred interaction |
| A refund received while the resolver is asking Recharge | A refund inside one lookup | The interaction stays live: runbook 4a |
| A valid token of another Recharge store is accepted | A merchant pasting the wrong token | Every order stays unknown: runbook, before go-live |
| Missing `is_prepaid` reads as one cycle | Recharge omitting a documented field on a prepaid order | The prepaid cycles after the first are not counted |
| The resolution queue is a jsonb field | Thousands of pending orders for one merchant | Slower runs; production has none today |
| Native SDK: `campaigns()` lists plans unmarked (left as is by the owner) | A merchant app on the native SDK and a subscription campaign | Display only: a plan step can read as a one-time reward |
| The sharing page's reward breakdown stays empty after one failed chunk load | A network failure on that one request | The answer text stays; the breakdown comes back on a reload |

## Open questions

- Step 0 items 1 to 9 above, each marked `TODO(spike)` in `RechargeSubscriptionResolver.ts`, `RechargeClient.ts` and `subscriptionSignals.ts`.
- Should renewals already paid as purchases under a `subscription_contract_*` source be audited? No clawback is planned.
- For the DB team, when volume asks for it: the due-resolution query filters on `subscription->>'nextAttemptAt'` per row; a timestamp column (or an expression index) would let large merchants' backlogs stay cheap. `findCountedCycles` runs on every sync; a partial index on purchase interactions with `subscription.counted = true`, by merchant and identity group, would serve it.
- Whether amount steps should count only subscription lines, leaving one-off add-ons on renewal orders out.

## Not done (v1)

- A purchase-campaign version of the `amount` progression (lifetime spend of a referee on one-off orders). The counting does not depend on subscriptions, but plans are opened by subscription checkouts and repeat one-off orders are not linked to the referee by customer id today.
- A referee progress hint ("12 € more to unlock +2 €") on `amount` plans: the plan payload carries no progress.

- Shopify-native and custom-webhook resolvers (designed above, built after Recharge).
- Recharge partner OAuth (pasted token until accepted).
- Frak referral codes and referral chaining on subscription plans.

## Later

- TODO: per-subscriber plan view for merchants (each ambassador's and referee's plan progress), probably in the campaign stats view.
