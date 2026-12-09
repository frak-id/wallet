# services/bootstrap — Compass

One-shot orchestrator that runs before the backend can serve traffic. Packaged as a Bun image and deployed as a K8s `Job` (`infra/gcp/backend.ts` → `bootstrapJob`); backend `KubernetesService` declares `dependsOn: [bootstrapJob]`.

## Steps (sequential, fail-fast)
The live order is `src/index.ts` — read it rather than trusting this list.
1. **Postgres Drizzle migrations** (`src/migrate-pg.ts`) — programmatic via `drizzle-orm/postgres-js/migrator`. Resolves the migrations folder + tracking table the same way `drizzle.config.ts` does (local / `_v2` / prod / dev).
2. **libSQL Drizzle migrations** (`src/migrate-libsql.ts`) — WebAuthn auth schema. Skipped if `LIBSQL_URL` is unset.
3. **Auth-binding back-fill** (`src/backfill-auth-bindings.ts`) — idempotent, batched. Skipped if `LIBSQL_URL` is unset.
4. **Business-account back-fill** (`src/backfill-business-accounts.ts`) — idempotent; no-ops until the `business_accounts` migration is applied.
5. **RustFS bucket provisioning** (`src/ensure-buckets.ts`) — creates `images-${STAGE}` (public-read) and `billing-${STAGE}` (private) via `@aws-sdk/client-s3` (Bun.s3 has no bucket-level ops). Idempotent. Skipped if `RUSTFS_ENDPOINT` is unset.
6. **Image size-variant back-fill** (`src/backfill-image-variants.ts`) — idempotent.

## Quick Commands
```bash
bun -F @frak-labs/bootstrap start                 # Run the orchestrator from source (all steps)
bun -F @frak-labs/bootstrap build                 # Bundle to dist/index.js (used by the Docker image)
bun -F @frak-labs/bootstrap db:generate:<env>     # Generate a Postgres migration (local | dev | prod — reads the gitignored .env.<env>)
bun -F @frak-labs/bootstrap db:migrate:<env>      # Apply Postgres migrations only
bun -F @frak-labs/bootstrap db:studio:<env>       # Drizzle Studio (Postgres)
bun -F @frak-labs/bootstrap db:generate:libsql    # Generate libSQL (auth) migration
bun -F @frak-labs/bootstrap db:migrate:libsql     # Apply libSQL migrations only
```

## Required Env
- `STAGE` — used for migration folder routing + bucket naming
- `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_SCHEMA`
- `LIBSQL_URL` — optional, libSQL step is skipped without it
- `RUSTFS_ENDPOINT`, `RUSTFS_ACCESS_KEY`, `RUSTFS_SECRET_KEY` — optional, bucket step is skipped without them

## Non-Obvious Patterns
- **Drizzle schemas live in `services/backend/`** — `drizzle.config.ts` here references them via `../backend/src/domain/*/db/schema.ts`. Migration generation reads from there; runtime migration only needs the SQL files in `./drizzle/`.
- **At most one migration per env per change.** A branch adds at most one migration to each env folder it touches (`drizzle/local/`, `drizzle/dev/`, `drizzle/libsql/`). A further schema change on the same branch, or a rebase onto a `dev` that gained a migration, means regenerating: remove the branch's migration from that env (the `.sql`, its `meta/<n>_snapshot.json`, its `_journal.json` entry) and run `db:generate:<env>` again. Never stack a second one. Run `bun run format` after generating: drizzle-kit rewrites `_journal.json` with 2-space indent and the format check rejects it.
- **No prod migration during dev work.** Never run `db:generate:prod` or touch `drizzle/prod/` on a feature branch: the prod migration is generated once on `dev` just before the release PR, covering every schema change since the previous one (`/skill:release` Phase 0 checks for it). The only exception is a hotfix branched from `main`.
- **Image is one-shot** — no reverse dependencies. Failures crash the Job and block backend rollout (intentional).

## See Also
Parent `/AGENTS.md` · `services/backend/AGENTS.md` · `infra/AGENTS.md` (bootstrap Job wiring) · `infra/gcp/backend.ts` · `infra/gcp/secrets.ts` (`bootstrapEnv`).
