# Subscription campaigns: progressive rewards (Recharge first)

Status: built in PR #541, not run against Recharge yet (Step 0 still open). Decisions agreed on 2026-11-24; step progressions and lazy resolution added on 2026-11-26 for a Recharge-heavy prospect (multiple schedules per subscriber, variable frequency, items changed between shipments). No new table; four columns and three indexes on existing tables need their migration (DB team). See [Open before release](#open-before-release).

Vocabulary: the code and this document say **step** and **cycle**; the dashboard and the Shopify app say **reward** (what a plan pays) and **payment** (what earns it). In the dashboard the plan's cost is **Cost per subscriber**, one period's is **Cost per reward**, and what the plan sets aside from the budget is **set aside**, never "reserved". Identifiers (`inactivityDays`, `stepBy`, `subscriptionReserve`) keep their names; only the displayed text changed.
Inputs: the backend reward pipeline as of `dev` on 2026-11-24, the Recharge API v2 (`2021-11`) docs, Shopify Admin API `2026-10`.

## Decisions

- Recharge is the first provider. Subscriptions are resolved behind one interface, so Shopify-native subscription apps (Skio, Loop, Appstle, Shopify Subscriptions) and custom/WooCommerce/PrestaShop subscriptions plug in later without changing the model.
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
| `purchases` | `subscription jsonb`; index on (`webhook_id`, `external_customer_id`); partial index on `subscription->>'state' = 'pending'` | Resolution state and result per order: `{ state: pending \| resolved \| unresolved, attempts, nextAttemptAt, kind, providerSubscriptionIds, cyclesCovered, merchandiseAmount }` |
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
3. Recharge lookup: does `GET /orders?external_order_id=<shopify id>` find the order, and how long after the Shopify webhook? Which fields give the product subtotal after discounts, and the prepaid ratio (`charge_interval_frequency / order_interval_frequency` on the subscription)?
4. Do refunds made in Recharge reach the Shopify order (so our existing refund path sees them)?
5. Which order webhook field carries the selling plan: `line_items[].selling_plan_id` or `selling_plan_allocation`?
6. Is Recharge `subtotal_price` the product subtotal after discounts, and does it include one-off add-ons on renewal orders?
7. How long can Recharge take to know a Shopify order? Today a lookup that finds nothing retries with backoff for 24 h; with real lag data, an order still unknown after the lag window can be given up earlier.

## Resolving subscription orders

`SubscriptionResolver` interface, one implementation per provider: `resolve(order) → { kind: "none" | "checkout" | "renewal" | "prepaid_shipment", providerSubscriptionIds, cyclesCovered, merchandiseAmount } | "retry"`.

**Candidates** (in `shopifyWebhook.ts`, only when the merchant has a `subscription_provider`): an order is a candidate if a line has a `selling_plan_id`, or its Shopify customer already has a resolved subscription order at this merchant (the new `purchases` index). A candidate's purchase is stored with `subscription.state = pending`. Every other order is untouched.

**Interactions stay where they are**: the claim and cart-attribute paths run as today, and `PurchaseInteractionCreator` copies `subscription` from the purchase into the payload. `BatchRewardOrchestrator` defers any interaction whose subscription is still pending.

**Resolver job** (`jobs/subscriptionResolution.ts`, every minute, advisory lock): takes due pending purchases, calls the resolver, retries with backoff (1 min → 2 h), and marks them `unresolved` once they are given up: after 24 h when a working provider keeps answering "unknown", after 7 days on every other path (see Outage grace).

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

**Renewal guard**: renewals must never be rewarded as purchases. For connected merchants, the deferral above does this. For merchants running Recharge without connecting it, the sync guard skips the claim/cart-attribute path on `source_name = subscription_contract`, the one signal certain enough to run without a provider; `rc_*` notes only make the order a candidate, and what the spike confirms for Recharge orders can extend the guard.

### Recharge resolver (v1)

- **Connection**: in the Shopify app, the merchant pastes a Recharge API token (`read_orders`, `read_subscriptions`). The backend checks both scopes against Recharge, then stores it encrypted with `subscription_provider = recharge`. Disconnecting clears the token and keeps the provider: the credentials become `{ v: 1, disconnectedAt }`, which the status reports as no provider (see Outage grace). The Recharge Technology Partner OAuth replaces the pasted token later; apply now, acceptance takes time.
- **Lookup**: `GET /orders?external_order_id=<id>&limit=250` follows `next_cursor` (at most 4 pages) and keeps only orders whose `external_order_id.ecommerce` is the asked id, so a filter Recharge ignores never hands back another order. A Shopify order split in several Recharge orders merges: subscription and charge ids joined, amounts summed, strongest kind wins (checkout, renewal, prepaid shipment), longest prepaid span. Each order gives `type` (`checkout` / `recurring`), `is_prepaid`, line items with `purchase_item_type` and `purchase_item_id` (subscription id), and the amounts; `GET /subscriptions/<id>` gives the intervals for `cyclesCovered`. Not found yet: `retry`. A prepaid shipment is a `recurring` order whose charge was already counted (exact test from the spike).
- **Rate limit**: Recharge leaks 2 calls per second from a 40-call bucket per token (4/s on Scale and Plus). `RechargeClient` spaces calls on one token by 500 ms, and a 429 comes back as `rate_limited` with Recharge's `Retry-After` (2 s by default). The resolver raises `SubscriptionRateLimitError`; the job counts the order as `throttled` and pushes it, with that merchant's other due orders of the batch, past `Retry-After` without spending an attempt. A batch also caps the orders it takes per merchant, and fewer for a merchant with a large backlog, so one backlog cannot fill every run or spend the token's request rate.
- **Failure handling** in the job: an order is marked `resolved` only once its interaction is written; an unexpected error goes through the normal retry and the 7-day give-up; a rejected token skips that merchant's remaining orders for the run (they are pushed 15 minutes, no attempt spent), and an unreachable Recharge does the same with a one-minute push, and a merchant whose stored token already failed is not called at all until it reconnects; a run stops after about 45 s so the advisory lock is never held for minutes. Writing `lastError` is conditional on the stored credentials being unchanged, so it cannot undo a reconnect made during the run.
- No Recharge webhooks: payments come in as Shopify orders, refunds through the Shopify order, and cancellations need no event since the reward expiry handles them. No endpoint, no signature check, no health job. Reconsidered on 2026-11-26 for the prospect above and kept: with lazy resolution the lookup volume is small, and webhooks would cost a second secret (the token's API Client Secret signs them), an endpoint and a re-registration job (Recharge deletes a webhook after 20 failed deliveries). Candidates for later: `charge/refunded` if refunds made in Recharge do not reach the Shopify order (Step 0.4), `charge/upcoming` for a pre-renewal nudge to the referee, lifecycle events for churn stats.
- Errors (revoked token, 401) are kept on the merchant webhook row and shown in the Shopify app card.

### Later resolvers

- **Shopify-native** (Skio, Loop, Appstle, Shopify Subscriptions): no API call. `selling_plan_id` → checkout; renewal signal (`source_name`) + known subscriber → renewal; `cyclesCovered = 1`.
- **Custom webhook**: optional `subscription { kind, id, cyclesCovered }` block on `CustomWebhookDto`, for WooCommerce Subscriptions, PrestaShop and headless merchants. Resolved on receipt, no job.

## Outage grace

A merchant whose Recharge connection is down (token rejected, disconnected, Recharge unreachable) must not lose the orders received meanwhile: they stay pending, and a reconnect counts them. The window is `OUTAGE_GRACE_MS` = 7 days.

- **Give-up windows** (`retryOrGiveUp(..., { window })`). 24 h (`GIVE_UP_AFTER_MS`) only when a working provider answers "unknown". 7 days for every other path: connection down or disconnected, throttled (a 429 on a 3-day-old order defers it), resolver error, unexpected failure, `canEarn` false, a confirmed renewal without a known subscriber. When a webhook is blocked, one write pushes all its due pending orders back without spending an attempt (`deferDueSubscriptions`), so a down merchant's backlog cannot fill the batch or be rewritten every minute: `AUTH_ERROR_RECHECK_MS` (15 min) for a rejected token or a disconnect, one minute (`BACKOFF_BASE_MS`) for a provider outage or a failed connection check, which may be a blip. Orders older than the window stay due and are given up one by one. While disconnected or down, selling-plan-only checkouts also wait (and get their plain-purchase reward only after the window), so a reconnect can still turn them into plans.
- **Soft disconnect, no schema change.** `disconnect()` keeps `subscription_provider` and writes `{ v: 1, disconnectedAt }` in place of the token. The resolver gets no provider from it (`resolveProvider` returns `null`), and `statusOf` reports `provider: null` plus `disconnectedAt`, so the Shopify card and the goal lock behave as for a merchant that never connected. The merchant detail reads `statusOf(...).provider`, never the raw column. `connect()` overwrites the stub. A second disconnect keeps the first time.
- **Tracking window.** `isTracking(webhook, now)`: a provider with a token, or a stub younger than 7 days. The Shopify webhook only marks orders pending while tracked, so orders received during the window get their candidate as usual (including the `subscription_contract` renewals, which skip attribution). After 7 days a merchant that left is untracked again.
- **Wake on recovery.** `PurchaseRepository.resetPendingBackoff(webhookId)` clears `nextAttemptAt` of the webhook's pending orders; `connect()` and a successful `recheckAuthError` call it, so a recovered backlog does not wait up to 2 h.
- **Backlog drain.** Oldest first, at most half a batch per webhook, and at most 10 (`BACKLOG_PER_WEBHOOK`) once a webhook has more than 50 due orders (`BACKLOG_THRESHOLD`), so a reconnect leaves most of the token's request rate to the merchant's own Recharge apps; each lookup goes through the existing throttle and 429 block. After a checkout resolves, the run forgets its memoised linked orders and plan check for that customer, but an unlinked renewal still waits for the plan the reward cron creates from that checkout, and is retried about a minute later. Idempotency is unchanged: `createIdempotent`, `hasCountedCharge`, the claim race re-check.
- **Reward cron.** `findUnprocessedForRewards` skips interactions whose `payload.subscription.state` is `pending`: they used to be deferred every tick and, ordered by age, filled the 100-row window of the whole platform. Resolution already emits `newInteraction`.
- **`paidAt`.** A renewal created at resolution time is dated at its order (`createdAt` passed to `PurchaseInteractionCreator`), so `findCountedCycles` (ordered by interaction `created_at`) keeps the cycle order and the duration and inactivity maths of the real payments. Time-of-day campaign conditions read the same date. A subscription order's checkout interaction is dated at its order on the late-claim and claim-first paths too (`PurchaseInteractionCreator` backdates only orders carrying a `subscription` block), so a checkout claimed late never sorts after a renewal backdated to a later order.
- **Status API.** `GET /merchant/:id/subscriptions` adds `disconnectedAt`, `graceDays` (7), `pendingOrders` (pending orders a resolution can still turn into rewards) and `oldestPendingAt`. `subscriptionStatus` on the merchant detail stays `connected | rejected | null`. The dashboard banner (rejected only) says how many orders will be counted; the Recharge card shows the reconnect deadline after a disconnect and the orders waiting.
- **Not recoverable.** Orders older than the window, or given up before this shipped, are not reopened: a `selling_plan`-only order may already have been paid as a plain purchase, so reopening could pay twice.
- **Risks.** Per-process probe timestamps stay in memory. `canEarn`-false orders linger 7 days instead of 24 h (cheap skipped rows). The `createdAt` backdating touches reward ordering code. A selling-plan checkout during an outage waits up to 7 days for its plain-purchase reward.

## Reward engine

- **Rule**: `subscription?: { inactivityDays, stepBy, stepAmount, stepDays }` on `CampaignRuleDefinition` (inactivity default 90, `stepBy` default `cycle`). When set, the campaign only matches checkouts (`purchase.subscription.kind = checkout`, implicit), and every reward definition carries a step range.
- **Reward**: optional `cycles?: { from, to }` on the three existing reward definitions (1 ≤ from ≤ to ≤ 24): plan steps, one per cycle on a `cycle` plan. "10 then 5 for 4 renewals" for the referrer is a fixed `10` on `{1,1}` and a fixed `5` on `{2,5}`; a percentage works the same way. Publish validation (`subscriptionRuleValidation.ts`): ranges required on a subscription campaign, forbidden otherwise, no overlap per recipient, no tiered reward, every paid recipient paid from step 1, no `chaining`; `stepAmount` > 0 on `amount` and only there, `stepDays` 1..365 on `duration` and only there; a range reaching step 2 or later is fixed or percentage on `amount`, fixed on `duration`.
- **Context**: `PurchaseContext.subscription = { kind, cyclesCovered }` (built by `InteractionContextBuilder`), and `isSubscription` for regular campaigns that want to exclude subscription checkouts.
- **Plan creation** (checkout interaction, subscription campaign matched, the referee has no plan at this merchant, under an advisory lock on merchant + referee): `RewardCalculator.calculatePlan` prices every step of every definition. Step 1, and every step of a `cycle` plan, is priced on the checkout's per-cycle amount (`merchandiseAmount / cyclesCovered`), exact for step 1 and an estimate for later percentage cycle steps. A later `amount` step is priced on `stepAmount` (already in reward-token units, no FX), a later `duration` step at its fixed amount. `RuleEngineService.consumeBudget` reserves the sum, unchanged. `BatchRewardOrchestrator` inserts one held row per step and recipient (`plan_step`, `expires_at = checkout + inactivityDays`) in its existing transaction, then calls `syncPlan` after commit.
- **Resubscription checkout** (plan exists): no evaluation; it counts as a cycle and runs `syncPlan`.
- **Renewal interaction**: no evaluation; `syncPlan`, then marked processed. Regular campaigns never see renewals.
- **Caps**: `countByCampaignsAndUserAsReferee` / `countByMerchantAndUserAsReferee` count rows, so a 5-step plan would count 5. Count `plan_step IS NULL OR plan_step = 1`.
- **Frak referral policy** (`resolveFrakReferralRewards`): plan rows skip the welcome-bonus redirect in v1.

## `syncPlan`: the one reconciler

`orchestration/reward/SubscriptionPlanOrchestrator.syncPlan(merchantId, refereeIdentityGroupId)`, idempotent, one transaction, `FOR UPDATE` on the plan's rows:

1. List the counted, uncancelled cycles since the anchor, in order, and map each step to the cycle that earns it under the plan's progression (see Counting; `amount` converts the payments after the first one to the reward token, before the transaction opens). `earned` = the number of steps mapped.
2. **Re-price** (`cycle` plans only) each held step that is newly earned and comes from a percentage definition: recompute it on its cycle's per-cycle amount (definition looked up by campaign, recipient and step), priced before the transaction opens. If it rises, `consumeBudget` the difference, and keep the reserved amount if the budget is short. If it falls, restore the difference. FX unavailable → the interaction is deferred, as purchases are today.
3. **Release** held rows with `plan_step ≤ earned` (`releaseHeld`, `ready_at = cycle paid at + campaign lockup`).
4. **Re-hold** (refund syncs only) released, unsettled rows whose step the refunded cycle earned (`reholdReleased`): the steps between `earned` without that cycle and `earned` with it, both counted at today's rates, so a rate move cannot re-lock a step of another cycle. A settled step stays paid, as with purchase refunds today. Other syncs never take a released step back.
5. **Extend** held rows: `expires_at = last counted cycle + inactivityDays`, whether or not that cycle earned a step (an `amount` or `duration` plan can be paid without earning).
6. **Re-arm**: steps that exist only as `expired` rows, when the latest counted cycle moves their deadline (a renewal paid in time but synced after the expiry job counts), get fresh held rows with their budget consumed; if the budget is short, skip and log, and the next cycle retries.
7. After commit, emit `reward_step_unlocked` for the rows released in step 3.

Budget changes are summed per campaign and reserved once, inside the sync's transaction, so a rollback returns them. Called from: plan creation, renewal and resubscription interactions (reward cron), and `cancelForRefund` when the cancelled interaction carries a `subscription` block. A post-checkout sync that defers or fails is retried, so a paid first step never stays held. A refund whose resync fails or defers fails the webhook, and a replayed refund runs the resync again.

A campaign that is no longer active (paused, archived, past its end) keeps releasing the steps it already reserved but spends nothing new: no re-arm, no re-price upward; a re-price downward still restores budget.

## Identity merges

A plan is the rows sharing one checkout interaction and one campaign; a referee group can hold several at a merchant. `syncPlan` locks every plan row of the group and reconciles each plan on its own: cycles counted from its own checkout, its own campaign, expiry, re-arm and re-price. Two plans of one recipient unlock in a single push.

`IdentityMergeService` moves the loser's `purchases`, `interaction_logs` (checkouts and cycles) and `asset_logs` (the recipient column, so referee and referrer rows alike) to the anchor in its own transaction, so nothing stays on the dissolved group. A plan is found through its checkout's group, so it follows the move.

In that same transaction the anchor's processed plan checkouts are reopened (`processed_at = NULL`) when any interaction moved, and the reward cron is woken after commit. The cron treats a reopened checkout as a cycle of a plan holder (never a new purchase) and runs `syncPlan` for the merged group: each plan counts the cycles of both sides from its own checkout. Reopening is durable, so a crash between merge and sync loses nothing.

Races: a sync that read the pre-merge group finds no rows for it and does nothing. The cron closes a cycle only while it is still in the group it synced, and a refund resync re-reads the cycle's group, so a merge landing in between leaves the work to the next run. A checkout evaluated against the dissolved group fails its insert on the group's foreign key and is retried against the anchor, where it counts as a cycle.

Time-windowed budgets: a plan reserves all its steps in the window current at creation, and what is given back later (expiry, re-price) lands in the window current by then. Publishing therefore requires every window of the budget to hold one whole plan (fixed steps, capped percentage steps at their cap); the window of a given-back amount is not tracked.

## Notifications

New `reward_step_unlocked` event type and `NotificationOrchestrator` template, batched per recipient per sync: the same message for the referrer and the referee, as shipped in `NotificationOrchestrator.ts` (`stepUnlockedMessage`): title "Reward unlocked!", body "+€5 unlocked at {merchant}" (French: « Récompense débloquée ! », « Vous avez débloqué 5 € chez {merchant}. »), with a generic body when no amount is known. It says nothing about the friend, so it never hints at a cancellation. An earlier draft had a referrer-specific body ("Your friend is still subscribed"); it was dropped because it was not true in every progression. Plan creation keeps `reward_pending`, counted per plan rather than per row (5 rows ≠ "5 rewards").

## Business dashboard

- **Goal**: a **Subscriptions** goal under Sales. Without a connected provider (exposed on the merchant read endpoint) it stays visible but disabled, with a hint: "Subscriptions work with Recharge on Shopify stores for now. Connect Recharge in the “Connections” tab of your store to use this goal." Sales no longer mentions subscriptions. The demo store is Recharge-connected (`mock/merchants.json`, and `useSubscriptionStatus` answers `recharge` in demo mode), so the goal step shows four cards there.
- **Reward step** of a subscription campaign: a **Reward progression** card (each renewal / amount paid / time subscribed, with the amount or days per reward), then the model: fixed or percentage, tiered disabled. A progression greys out the models it cannot price (`allowedModels`): `duration` keeps fixed only.
- **Periods**: the plan is a list of periods chained from step 1; each starts where the previous one ends and the last one's end is the plan length (24 at most). By default there is one period covering the whole plan ("All payments"); "Add a period" splits it, like adding a tier. Each period card reuses the one-shot reward component (`CpaSplit`: "Cost per reward", Frak 20% commission bar, 80/20 recommendation, ambassador/referee split). A period can pay nothing, except the first and the last; the first period must pay everyone the plan pays later. Each period writes one ranged definition per paid side; reading a stored plan cuts periods wherever either side's reward changes, and a shape the periods cannot express (tiers, mixed models, overlaps, caps) loads read-only.
- **Card names** follow the progression: "Payments 2 to 5" for `cycle`, "Rewards 2 to 5" for `amount` and `duration`, with a caption saying when each step unlocks ("Renewal 3", "Day 60", "40 € paid").
- **Totals**: per side, Frak commission and "Cost per subscriber"; "≈" only on a `cycle` plan's percentages. An `amount` plan's percentage reads "10% + 3€": the first payment's share, then the later steps in money.
- **Budget step**: says the cost of the whole plan, commission included, is set aside from the budget for each new subscriber, and that rewards that expire before they are paid go back to it (`subscriptionReserve`). A plan with an uncapped percentage warns that its cost is not part of what is set aside.
- **Recharge connection** ("Connections" tab of the store, `merchantEdit.tabs.integration`): connect, replace or disconnect the token. While the token is rejected a banner on every merchant page says how many orders of the last 7 days will be counted once it works again; after a disconnect the card says until when a reconnect still counts the orders received meanwhile.
- **Regular sales campaigns**: an "Exclude subscription orders" toggle (`purchase.isSubscription neq true`).
- **Validation step and details sheet** name the rewarded action "Subscription started" (the first payment of a Recharge subscription), not the order trigger the rule stores, and list the progression with the plan end, each period with its split and when it unlocks ("First payment → Renewal 2"), "Cost per subscriber" and the reward expiry ("N days without a payment"). The minimum amount reads "Minimum first payment" and the payout delay "after each payment", since a plan checks its conditions on the checkout only and holds each released reward for the lockup from its own payment. The details sheet's trigger card adds the payments counted (over 0, refunds excluded). Stats: live plans, "Rewards paid", "Set aside" vs "Paid". The demo store has a live plan, `camp_009`.

## Shopify app

A "Subscriptions" card in settings: pick Recharge, paste the token, see the status and last error, disconnect. Optional, so not in the onboarding wizard (`utils/onboarding.ts`). The token goes straight to the backend; the Shopify app stores nothing.

## Wallet

- **History**: `RewardHistoryOrchestrator` collapses a plan's rows (same interaction, campaign and recipient, `plan_step` set) into one item: `amount` = plan total, and a new optional `plan`: `{ stepBy, stepDays?, stepsEarned, stepsTotal, paidAmount, pendingAmount, estimated, steps: [{ step, amount, estimated, status, availableAt?, settledAt? }] }`; the item's status follows the next step still to earn (settled once none is left and one was earned). Paid = settled; pending = everything else still live.
- **Detail sheet** (`RewardDetailModal`): the total (with "≈" if estimated), paid / pending, then the steps: paid, unlocking on a date, upcoming, expired. The plan carries `stepBy` (and `stepDays`): a `cycle` plan counts "payments" and an upcoming step reads "unlocks at the next renewal"; the others count "rewards", an upcoming `amount` step reads "unlocks as the subscription continues" and a `duration` one "unlocks after N days of subscription". **Privacy**: the referrer is never told their friend cancelled (`planWording.test.ts` checks every upcoming wording).
- **Unpaid total** (`getUnpaidTotal`): treat upcoming steps the way held game rewards are treated today.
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

- **Drizzle migrations, by the db team** (the schema is in the code, no migration is written on this branch):
  - `merchant_webhooks`: `subscription_provider text`, `subscription_credentials text`.
  - `purchases`: `subscription jsonb`; index `purchases_webhook_customer_idx` on (`webhook_id`, `external_customer_id`); partial index `purchases_subscription_pending_idx` on `created_at` where `subscription->>'state' = 'pending'`.
  - `asset_logs`: `plan_step integer`; partial unique index `asset_logs_plan_step_live_idx` on (`interaction_log_id`, `campaign_rule_id`, `recipient_type`, `plan_step`) over live statuses.
  - Optional, see Open questions: a timestamp column or expression index for the due-resolution query, and a partial index serving `findCountedCycles`.
- **A prepaid shipment read as a renewal.** `readOrder` calls a recurring prepaid order a shipment only when its subtotal is 0 or its charge is already counted (`isChargeCounted`). A shipment with a non-zero subtotal that is resolved before the order that paid its charge is counted would be read as a renewal and counted as a cycle. Closing it needs a Recharge call that lists orders by `charge_id`. That API is unverified, so it is a `TODO(spike)` like the others in `RechargeSubscriptionResolver.ts`.
- **Shopify Markets currency mismatch.** `merchandiseAmount` is kept only when Recharge's `currency` equals the order's currency, otherwise it is 0 (nothing earned). Whether Recharge reports the shop or the presentment currency is unverified (`TODO(spike)` in `RechargeSubscriptionResolver.ts`); until it is, a Markets store may see its renewals not count.
- Step 0 (the dev-store spike) is still open; see below.

## Open questions

- Step 0 items 1 to 7 above, each marked `TODO(spike)` in `RechargeSubscriptionResolver.ts` and `subscriptionSignals.ts`.
- For the DB team, with the columns migration: the due-resolution query filters on `subscription->>'nextAttemptAt'` per row; a timestamp column (or an expression index) would let large merchants' backlogs stay cheap. `findCountedCycles` runs on every sync; a partial index on purchase interactions with `subscription.counted = true`, by merchant and identity group, would serve it.
- Whether amount steps should count only subscription lines, leaving one-off add-ons on renewal orders out.

## Not done (v1)

- A purchase-campaign version of the `amount` progression (lifetime spend of a referee on one-off orders). The counting does not depend on subscriptions, but plans are opened by subscription checkouts and repeat one-off orders are not linked to the referee by customer id today.
- A referee progress hint ("12 € more to unlock +2 €") on `amount` plans: the plan payload carries no progress.

- Shopify-native and custom-webhook resolvers (designed above, built after Recharge).
- Recharge partner OAuth (pasted token until accepted).
- Frak referral codes and referral chaining on subscription plans.

## Later

- TODO: per-subscriber plan view for merchants (each ambassador's and referee's plan progress), probably in the campaign stats view.
