---
name: verify-referral-e2e
description: Rerun the real Frak referral chain end to end on a dev Shopify store (frak-dev-05) and the dev wallet — product-page share iframe, share link, referee checkout on a Recharge subscription plan with the Shopify test gateway, thank-you card, wallet /sharing, /install reward code, wallet claim, wallet plan view — in headless Chromium, and capture proof. Use to prove a change to the SDK, listener, Shopify app, sharing/install pages or reward pipeline works across the whole chain (currency, attribution, plan rewards), or to reproduce a bug that only shows on the real store. It WRITES to dev (orders, reward codes, wallets); for mocked UI checks use verify-listener, verify-shopify or verify-wallet.
---

# Verify the referral chain on a dev store

One harness, `.pi/skills/verify-referral-e2e/scripts/verify-referral.sh` (`H` below), run from anywhere in the repo. Each `flow` drives one hop of the chain in a fresh Chromium against the **real** dev Shopify storefront, `https://wallet-dev.frak.id` and the gcp-dev backend. Nothing is mocked and there is no local server: Launch is the store itself.

Read [`features/README.md`](features/README.md) before driving: it maps each hop to its recipe, proof and traps.

## What this covers (and what it does not)

- Covers the join nothing else does: `verify-listener` and `verify-shopify` are mocked, `verify-wallet --real-dev` starts at the wallet. It found FRA-479, FRA-480 and FRA-481.
- Dev only. `stores.json` is the allowlist; the runner refuses a store that is not in it, any wallet origin other than `https://wallet-dev.frak.id`, and aborts requests to `wallet.frak.id` / `backend.frak.id`. There is no prod mode on purpose.
- Chromium only. WebKit blocks repeated navigations on Shopify.
- Not covered: real payments (Shopify test gateway only), payout settlement (plan steps stay "On its way" for 10+ minutes), native apps.

## Doctor

Read-only. Run first, and whenever a run fails before the first step.

```bash
export FRAK_E2E_STORE_PASSWORD=<storefront password>   # Shopify admin: Online Store > Preferences > Password protection
.pi/skills/verify-referral-e2e/scripts/verify-referral.sh doctor
```

Every line must be `ok` (exit 0): node, bun, `@playwright/test` and its Chromium in `apps/wallet`, the passkey bundler, the password variable, each store in `stores.json` parses and is allowed, and the store, wallet and backend answer 200. It lists the personas that already have a passkey and how many dev writes the ledger holds.

## Drive

```bash
H flow <share|checkout|sharing-page|claim-code|wallet-plan> [--store S] [--persona P] [--from <run dir>] [--link URL] [--headed]
```

The chain, with what each hop reads from the previous run (`--from` loads that run's `result.json`):

| Flow | Does | Needs | Records |
|---|---|---|---|
| `share` | referrer on the product page → "Share and earn" → listener dialog → "Copy link" → "Collect my rewards" → `/install` | nothing | share link, reward code |
| `checkout` | referee opens the share link, adds the plan, pays with the test gateway, reads the thank-you card | `--from <share run>` (or none: no referral) | order, `/sharing` link |
| `sharing-page` | opens the `/sharing` link → "Copy link" → "Collect my rewards" → `/install` | `--link URL` or `--from <checkout run>` | reward code |
| `claim-code` | new persona → `/register` → "I have a reward code" → sign up | `--from <run with a reward code or a /sharing link>` | wallet address |
| `wallet-plan` | logs in, reads home, history, plan detail | `--persona P` or `--from <claim-code run>` | amounts shown |

A full pass is `share` → `checkout --from` → `claim-code --from` → `wallet-plan --from`; `sharing-page` is the standalone-page check for any `/sharing` link.

- **Personas.** A persona is a passkey file `~/.pi/verify-wallet/e2e-<store>-<persona>.json` (private key, shared by every worktree; `VERIFY_REFERRAL_PERSONA_DIR` overrides the directory). Defaults: `share` referrer, `checkout` and `sharing-page` referee, `wallet-plan` referrer, `claim-code` a fresh `claimant-<UTC stamp>` that `wallet-plan --from` picks up again. `claim-code` refuses a persona that already has a passkey: it registers a new wallet.
- **Assertions** each flow makes before it passes: every reward amount is in the store currency (`stores.json` `currency`), the share link carries `fCtx`, the cart line is on the subscription plan before payment, the thank-you `/sharing` link carries `currency=`, a plan item exists in the wallet.
- Handles are `getByRole` names and the listener iframe found by its `/listener` URL; confirm a name against the latest `*.aria.yml` before trusting it.

## Evidence

Every flow run writes a new `.pi/verify-evidence/referral-e2e/<UTC timestamp>-<flow>/` in the **main checkout**, even when run from a worktree, so the ledger outlives worktrees (self-gitignored, never reused or overwritten):

| File | Content |
|---|---|
| `result.json` | `{ flow, store, persona, status: "pass"\|"fail", failure?, inputs, created: { orders, rewardCodes, walletAddresses, shareLinks, sharingLinks }, observed }`; written after every recorded write, so a crash keeps what it created (`status: "running"` until the end) |
| `NN-<step>.png`, `NN-<step>.aria.yml`, `steps.log` | each step; the ARIA snapshot is of the target (page, listener frame or popup) |
| `FAIL.png`, `FAIL.aria.yml` | state at the failure |
| `console.log`, `network.log` | browser console; every Frak and store request with its status |
| `../ledger.jsonl` | one line per thing created, across all runs: `{ at, flow, store, persona, run, kind, value }` |

`H gallery` writes `index.html` over every run, captioned from each `result.json`.

Proof standards: report each run dir with its `status`; amounts come from `observed`, not from a screenshot you read by eye. A hop you could not reach is reported with the command and the missing input, never as verified through another path. Wallet amounts render in the wallet's currency (€) whatever the store currency is.

## Cleanup

A flow closes its own browser; there is nothing to stop. The runner bundles the passkey helpers into a `mktemp -d` under `apps/wallet/node_modules/.cache/verify-referral/` and removes exactly that directory on exit. Evidence, the ledger and persona passkeys are never deleted. Dev data (orders, wallets, codes) stays on dev; the ledger is how you find it.

## Helpers

- `scripts/verify-referral.sh` — the entry above; `--help` prints usage.
- `scripts/run.mjs` — Playwright runner started by `flow`; builds the context, passkey, `step`/`record`/`observe`, writes `result.json`.
- `scripts/lib.mjs` — store allowlist, storefront unlock, amount and reward-code readers, the shared `/sharing` → `/install` hop.
- `scripts/gallery.mjs` — the HTML index.
- `../verify-wallet/scripts/bundle-auth.sh` — shared with `verify-wallet --real-dev`: bundles the e2e suite's passkey mock and `AuthPage`.
- `stores.json` — the store allowlist: domain, wallet, backend, merchant, product handle, selling plan, currency. Add a store here to drive it; the wallet must stay `https://wallet-dev.frak.id`.
