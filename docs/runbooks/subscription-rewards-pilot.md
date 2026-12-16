# Subscription rewards: operating the first merchants

Subscription campaigns have no back-office screen yet. This page is what an operator runs to see whether subscription
orders are being classified, which ones were given up and why, and how to repair the few states that do not heal on
their own. Every query is read-only unless its heading says **Repair**. Design: `docs/plans/subscription-rewards.md`.

Open a tunnel (`frak-gcp tunnel prod`) and connect with the bootstrap credentials. Set the merchant once:

```sql
\set merchant '00000000-0000-0000-0000-000000000000'
```

## Before the campaign goes live

1. The merchant connected Recharge in the Shopify app, and `GET /business/merchant/:merchantId/subscriptions` returns
   `provider: "recharge"` with no `lastError`.
2. The token belongs to this shop. The token check proves the scopes, not the shop: place one test subscription order,
   then check that it leaves the queue as `resolved` (query 1). A token of another Recharge store leaves every order
   `pending`, then `unresolved` with reason `provider_unknown`.
3. The campaign pays in one token. A token pegged to the shop currency keeps `amount` plans free of rate moves.
4. The campaign budget has no time window (`durationInSeconds: null`) unless the merchant wants one: a plan reserves
   all its steps on day one, in the window of that day, and unpaid steps given back months later return to no window.
5. The payout delay (`defaultLockupSeconds`) is at least the merchant's refund window, so a refund reaches a reward before it
   settles.

## Every morning

### 1. Queue health

```sql
SELECT p.subscription->>'state'      AS state,
       p.subscription->>'candidate'  AS candidate,
       p.subscription->>'reason'     AS reason,
       p.identity_group_id IS NOT NULL AS linked,
       count(*)                      AS orders,
       min(p.created_at)             AS oldest,
       max((p.subscription->>'attempts')::int) AS max_attempts
FROM purchases p
JOIN merchant_webhooks w ON w.id = p.webhook_id
WHERE w.merchant_id = :'merchant'
  AND p.subscription IS NOT NULL
  AND p.created_at > now() - interval '14 days'
GROUP BY 1, 2, 3, 4
ORDER BY 1, 2, 3, 4;
```

- `pending` and `linked = false`: nobody claimed the order. It is never sent to Recharge and is dropped after 24 hours
  (reason `unclaimed`). Expected for most orders.
- `pending`, `linked = true` and older than one hour: look at the resolver logs (section "Logs").
- `pending` with reason `currency_mismatch`: held for an operator, see "Repair: currency hold".

### 2. Orders given up

```sql
SELECT p.external_id, p.subscription->>'candidate' AS candidate, p.subscription->>'reason' AS reason,
       (p.subscription->>'attempts')::int AS attempts, p.created_at, p.updated_at,
       p.identity_group_id IS NOT NULL AS linked
FROM purchases p
JOIN merchant_webhooks w ON w.id = p.webhook_id
WHERE w.merchant_id = :'merchant'
  AND p.subscription->>'state' = 'unresolved'
  AND p.updated_at > now() - interval '7 days'
ORDER BY p.updated_at DESC;
```

| Reason | Meaning | The order then |
|---|---|---|
| `unclaimed` | No Frak identity was ever linked to the order. | Earns nothing, as any unclaimed order. |
| `provider_unknown` | Recharge did not know the order for 24 hours. | `selling_plan`: paid as a plain purchase. `possible_renewal`: no reward. |
| `provider_incomplete` | Recharge answered without a field the classification needs, for 7 days. | Same split. Check the Recharge order by hand. |
| `provider_unavailable`, `provider_throttled`, `provider_auth`, `provider_disconnected` | The connection was down for 7 days. | Same split. Reconnect earlier next time. |
| `unattributed` | A renewal whose subscriber has no plan. | No reward. Expected for subscribers who joined before the campaign. |
| `rewarded_as_purchase` | Recharge calls it a subscription order, but its purchase reward was earned before its signal arrived. | Keeps the purchase reward. No plan. Count these: many of them mean the first delivery carries no signal. |
| `resolution_error`, `missing_webhook` | A bug or a deleted webhook. | Read the error log of that order. |

A `linked` order given up as `provider_unknown` on a shop that sells subscriptions is the signal to investigate first.

### 3. Plans and their steps

```sql
SELECT a.interaction_log_id AS plan_checkout, a.campaign_rule_id, a.recipient_type,
       min(a.created_at) AS created_at,
       count(*) AS steps,
       count(*) FILTER (WHERE a.released_at IS NOT NULL) AS released,
       count(*) FILTER (WHERE a.status = 'settled')      AS settled,
       count(*) FILTER (WHERE a.status = 'expired')      AS expired,
       count(*) FILTER (WHERE a.status = 'cancelled')    AS cancelled,
       sum(a.amount) FILTER (WHERE a.status IN ('pending', 'processing', 'bank_depleted', 'settled')) AS live_amount
FROM asset_logs a
WHERE a.merchant_id = :'merchant'
  AND a.plan_step IS NOT NULL
GROUP BY 1, 2, 3
ORDER BY created_at DESC;
```

Step releases per day (the unlock analytics event misses the first step, this does not):

```sql
SELECT date_trunc('day', a.released_at)::date AS day, a.recipient_type, a.plan_step, count(*), sum(a.amount)
FROM asset_logs a
WHERE a.merchant_id = :'merchant' AND a.plan_step IS NOT NULL AND a.released_at IS NOT NULL
GROUP BY 1, 2, 3
ORDER BY 1 DESC, 2, 3;
```

### 4. States that do not heal on their own

Each of these needs a process crash or a race at an exact moment. Both should return no row.

**4a. A refunded order whose interaction is still live** (refund received while the resolver was asking Recharge):

```sql
SELECT p.id AS purchase_id, p.external_id, i.id AS interaction_id, p.status
FROM purchases p
JOIN merchant_webhooks w ON w.id = p.webhook_id
JOIN interaction_logs i
  ON i.merchant_id = w.merchant_id AND i.type = 'purchase' AND i.external_event_id = 'purchase:' || p.external_id
WHERE w.merchant_id = :'merchant'
  AND p.subscription IS NOT NULL
  AND p.status IN ('refunded', 'cancelled')
  AND i.cancelled_at IS NULL;
```

**4b. An order that left the queue while its interaction still waits** (crash between the two writes):

```sql
SELECT p.id AS purchase_id, p.external_id, i.id AS interaction_id, p.subscription
FROM purchases p
JOIN merchant_webhooks w ON w.id = p.webhook_id
JOIN interaction_logs i
  ON i.merchant_id = w.merchant_id AND i.type = 'purchase' AND i.external_event_id = 'purchase:' || p.external_id
WHERE w.merchant_id = :'merchant'
  AND p.subscription->>'state' IN ('resolved', 'unresolved')
  AND i.payload->'subscription'->>'state' = 'pending'
  AND i.processed_at IS NULL;
```

## Logs

The resolver runs every minute (`subscriptionResolution` cron). Stable messages to query:

| Message | Level | When |
|---|---|---|
| `Subscription resolution run completed` | info | Every run. Fields: `selected`, `resolvedByKind`, `givenUpByReason`, `providerCalls`, `elapsedMs`, `budgetExhausted`. |
| `Subscription order given up` | warn | Each give-up. Fields: `merchantId`, `purchaseId`, `orderId`, `candidate`, `reason`, `attempts`, `ageMs`. |
| `Subscription order held on a currency mismatch` | warn | An order held for an operator. |
| `Order delivered with a subscription signal` | info | Each delivery that carries a signal. Fields: `merchantId`, `orderId`, `signal`, `candidate`. Shows which signal real orders carry, and on which delivery. |
| `Deferred interaction: its order's subscription state moved during the evaluation` | info | The reward job stopped a payment because a signal or an answer landed meanwhile. |
| `Recharge lookup truncated`, `Recharge order lacks a field its classification needs`, `Recharge charge does not tell which order paid it`, `Recharge answered with an unexpected shape` | warn | Recharge answered in a shape the code does not trust. The order is retried, never guessed. |

`budgetExhausted: true` on several runs in a row, or `elapsedMs` above 45,000, means the backlog outgrew one run.
Run duration and last success are already exported as `cron_run_duration_seconds` and
`cron_last_success_timestamp_seconds` with `cron="subscriptionResolution"`.

## Repairs

Run each repair inside a transaction, read the row first, and keep the ids in the incident note.

### Repair: run a plan's sync again

```sql
UPDATE interaction_logs SET processed_at = NULL
WHERE id = '<interaction_id>' AND cancelled_at IS NULL;
```

`<interaction_id>` is the plan's checkout. The next reward run sees the existing plan and syncs it: it releases what
is earned and still held, and re-prices a step whose payment changed. No budget edit is needed.

### Repair: refunded order still live (4a)

Make Shopify send the order again: any edit of the order (adding a tag is enough) fires `orders/updated`, and every
delivery of a refunded order runs the refund path. That path cancels the interaction, cancels its unpaid rewards,
returns their budget and re-holds the step the refunded payment had released. Do not mark the interaction cancelled by
hand: that skips the re-hold.

### Repair: interaction still pending after its order left the queue (4b)

Put the order back in the queue. The resolver then writes both sides again.

```sql
UPDATE purchases
SET subscription = jsonb_build_object(
        'state', 'pending', 'attempts', 0, 'nextAttemptAt', NULL,
        'candidate', coalesce(subscription->>'candidate', 'possible_renewal'))
WHERE id = '<purchase_id>'
  AND subscription->>'state' IN ('resolved', 'unresolved')
  AND NOT EXISTS (
      SELECT 1 FROM asset_logs a WHERE a.interaction_log_id = '<interaction_id>');
```

The `NOT EXISTS` guard matters: an order that already produced rewards must not be classified a second time. A
resolved order keeps no candidate, so the statement requeues it as a possible renewal: if Recharge then does not know
it, it earns nothing.

### Repair: currency hold

A held order has `reason = 'currency_mismatch'` and both currencies under `currencies`. Nothing retries it. Once the
cause is understood (and fixed, if the code compares the wrong currency), release it:

```sql
UPDATE purchases SET subscription = subscription - 'reason' - 'currencies'
WHERE id = '<purchase_id>' AND subscription->>'reason' = 'currency_mismatch';
```

### Repair: requeue an order that was given up

Only for an order whose interaction has no reward yet (same guard as 4b). A `selling_plan` order given up as
`provider_unknown` was already released as a plain purchase and may have been paid: check `asset_logs` first.

## Stopping

There is no feature flag. In order of reach:

1. **Pause the campaign** in the dashboard. No new plan is created and no new budget is reserved. Steps already
   reserved keep being released and settled.
2. **Disconnect Recharge** in the Shopify app (`DELETE /business/merchant/:merchantId/subscriptions`). Recharge is no
   longer called. Orders keep being stored as pending for 7 days, so a reconnect still counts them.
3. Nothing stops the settlement of rewards that are already released, short of pausing the settlement job for everyone.
