# services/backend — Compass

Elysia.js API with DDD (one folder per domain under `src/domain/` + an orchestration layer). Bun runtime. PostgreSQL (Drizzle) for most domains + libSQL/Turso for WebAuthn credentials. Packaged via `Dockerfile` as a bundle, not a compiled binary: `build.ts` (Bun.build + SWC) emits `dist/index.js`, run by `bun --smol` on a linux/amd64 image, with `lightningcss` installed beside it for its native glibc addon. `bun compile` (AOT) was benchmarked on Bun 1.5 and rejected: 1.5–1.8× CPU per request for memory and startup gains prod doesn't need. Bootstrapping (Drizzle migrations + RustFS bucket provisioning) lives in `services/bootstrap/` as a one-shot K8s Job.

## Quick Commands
```bash
bun run dev          # SST shell
bun run test         # backend-unit (Node env, sequential)
```
Drizzle migration commands (`db:generate`, `db:migrate`, `db:studio`, libSQL variants) live in `services/bootstrap/` — run them from there.

## Structure (only non-obvious parts)
```
src/
├── api/                 # BFF: user, business, external, common
├── orchestration/       # Orchestrators, some loose, some grouped in subfolders — ONLY place for cross-domain logic
│   └── context.ts       # Orchestrator singletons (imports from domain contexts)
├── domain/*/            # One folder per bounded domain (`ls src/domain`)
│   ├── db/schema.ts     # Drizzle schema (pgTable — except `auth` which uses sqliteTable for libSQL)
│   ├── repositories/    # Data access
│   ├── services/        # Pure business logic (no cross-domain imports)
│   ├── context.ts       # `{Domain}Context.{repositories,services}` singletons
│   └── index.ts         # Public exports
├── infrastructure/      # blockchain, persistence (postgres + libsql), messaging, integrations,
│                       # external, keys (KMS), dns, pricing, rateLimit, macro (Elysia middleware)
├── jobs/                # Background tasks
└── utils/
```

## Flow Rules
```
Simple:  api → service → repository
Complex: api → orchestrator → (services | repositories)

FORBIDDEN: service → service (cross-domain) · service → orchestrator · repository → service
```

## Constructor Pattern (DI)
```ts
// CORRECT — required readonly params
constructor(
  readonly repo: IdentityRepository,
  readonly rewardsHub: RewardsHubRepository,
) {}

// WRONG — nullable with default fallback
constructor(repo?: IdentityRepository) { this.repo = repo ?? new IdentityRepository(); }
```

## Non-Obvious Patterns
- **Use `{Domain}Context.services.*` everywhere** — never `new Service()` in API handlers.
- **Drizzle schemas live per-domain** (`src/domain/*/db/schema.ts`) — no central `schema.ts`. Not every domain has one (e.g. `wallet`, `campaign-bank`, `media` are DB-less).
- **Migrations: at most one per env per change, never a prod one during dev work** (hotfix only). Schema edits live here, migrations in `services/bootstrap/drizzle/` — the full rule is in `services/bootstrap/AGENTS.md`.
- **WebAuthn credentials live in libSQL/Turso** (`src/domain/auth/db/schema.ts` uses `sqliteTable`). Append-only, shared across environments. PostgreSQL backs every other domain. A credential id added by hand to `banned_authenticators` is treated as unknown and its wallet sessions are refused once each pod reloads the list (every minute, under traffic). Migration config (`drizzle-libsql.config.ts`) lives in `services/bootstrap/`.
- **Macro pattern** = reusable Elysia middleware (auth, rate limit, CORS) in `src/infrastructure/macro/`.
- **Path aliases**: `@backend-utils`, `@backend-infrastructure/*`, `@backend-domain/*` (see tsconfig).
- **BFF split**: `src/api/{user,business,external,common}` — pick the right one by consumer, not by feature.
- **Blockchain via viem + permissionless + ox**; Pimlico/ZeroDev for ERC-4337 bundler/paymaster.
- **Merkle oracle** for purchase proofs. LRU cache for token metadata.
- **Error-as-body**: some endpoints return HTTP 200 with error payload inside body (legacy plugin integrations) — check the shape, not the status.
- **Ops scripts are thin CLIs**: `scripts/{frakGame,walletHistory,genSetupCode}.ts` and the dashboard's platform-admin Internal page (`src/api/business/internal/`, every group behind `platformAdminAuthenticated`, money moves also `requireStepUp`) call the same `src/orchestration/internal/` orchestrators. Change behaviour there, never in a script.
- **Promotion boosts are their own `asset_logs` rows**: a Frak promotion (`domain/promotion`, applied in `orchestration/promotion/`) pays the extra share as a row on `FRAK_MERCHANT_ID` with `promotion_id` set and no `campaign_rule_id`, so the Frak bank settles it. A query counting a user's rewards on the Frak merchant (welcome bonus claimed, referee caps) must exclude `promotion_id IS NOT NULL`.
- **Media storage via Bun.s3** (`src/domain/media/repositories/MediaStorageRepository.ts`). Bucket provisioning is NOT runtime — handled by `services/bootstrap/`. Local dev requires running `bun -F @frak-labs/bootstrap start` once before `bun dev`.
- **Subscription resolution (Recharge)**: the merchant's token is AES-GCM encrypted (`SubscriptionCredentialsCipher`) under a key derived from the admin-wallet master key, so rotating that key makes every stored token unreadable and merchants must reconnect. A key that cannot be loaded is thrown as itself and retried; only `SubscriptionCipherIntegrityError` (a bad blob) records a connection error on the merchant. The `subscriptionResolution` job runs under a Postgres advisory lock (`jobs/locks.ts`, one instance at a time) with a ~45 s run budget (`RUN_BUDGET_MS`); in `SubscriptionResolutionOrchestrator` an order the working provider does not know is given up after 24 h, while every outage path (provider down, throttled, token rejected, merchant disconnected) waits 7 days.

## Anti-Patterns
`new Service()` in handlers · cross-domain service imports · service → orchestrator · nullable DI params · raw SQL (use Drizzle) · blocking ops in handlers · central `schema.ts`.

## See Also
Parent `/AGENTS.md` · `services/bootstrap/` (migrations + bucket bootstrap) · `infra/AGENTS.md` (bootstrap Job, GKE deploy) · `packages/app-essentials/` (ABIs, addresses).
