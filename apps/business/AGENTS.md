# apps/business — Compass

TanStack Router SPA merchant dashboard. Largest app. Campaigns/members/analytics. Served behind nginx in production.

## Quick Commands

```bash
bun run dev          # SST + Vite on port 3001
bun run build        # Static output (dist/)
bun run typecheck    # tsc (native, TypeScript 7)
bun run test         # business-unit Vitest project
bun run videos       # tutorial videos (Playwright + demo mode) → scripts/tutorial-videos/README.md
```

## Key Files

- `src/routes/__root.tsx` — root shell · `src/routes/_restricted/` — auth guards for dashboard
- `src/module/{auth,campaigns,common,dashboard,forms,internal,login,members,merchant,settings}/` — features. `internal` is the platform-admin-only Internal page (`/internal`, one guard on its layout route, own `feature-internal` lazy chunk so merchants never download it)
- `src/stores/` — Zustand stores (separate from modules)
- `nginx.conf` — production SPA fallback; local `preview` differs from prod
- `vite.config.ts` — `define` block bakes config at build time

## Non-Obvious Patterns

- **Build-time config only**: `.env` changes need full rebuild — no runtime env reflection.
- **Individual Zustand selectors are mandatory here**: this app is the most sensitive to re-render storms (many subscribers).
- **Production = nginx with pre-compressed gzip**: CI generates `.gz` siblings; vite `preview` does not serve them — expect size/cache differences.
- **Restricted-route pattern**: `_restricted` layout centralises auth; do NOT add guards per-route.
- **UI**: uses `@frak-labs/design-system` (Vanilla Extract) + `@frak-labs/ui-preview`.
- **Type-safe API** via `authenticatedBackendApi` (`src/api/backendClient.ts`, Eden Treaty) — do not hand-roll fetches; the client already carries backend types.
- **i18n location**: translations live in `src/i18n/locales/{en,fr}/translation.json`; FR is the fallback language. Both are lazy-loaded before first render, and `index.html` preloads the detected one alongside the boot JS (`src/i18n/preloadScript.ts`, kept in step with the detector by its test). Regen types via `bun run i18n:types` after adding keys. Single `translation` namespace — no `customized` namespace (wallet-only).

## Anti-Patterns

Runtime env var reads · whole-store Zustand subscription · CSS Modules or plain `.css` (use Vanilla Extract `.css.ts`) · Tailwind · adding guards per route instead of via `_restricted`.

## See Also

Parent `/AGENTS.md` · `services/backend/AGENTS.md` (API contract) · `packages/ui-preview/`.
