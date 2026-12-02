# sdk/core — Compass

Framework-agnostic core SDK. Dual build: NPM (`dist/`, ESM+CJS+types) and CDN (`cdn/bundle.js`, IIFE, `window.FrakSDK`).

## Key Files
- `src/index.ts` — main barrel
- `src/actions/` — one action per file, listed by `src/actions/index.ts`
- `src/clients/` — `createIFrameFrakClient`, `setupClient`, iframe communication
- `src/types/rpc/` — `IFrameRpcSchema` + per-method types
- `src/bundle.ts` — CDN entry (IIFE)
- `src/utils/` — compression (`compressJsonToB64`), base64url, URL builders, `sdkConfigStore`, `FrakContextManager`

## Subpath Exports
`.`, `./actions`, `./bundle`, `./rewards`, `./identity`, plus the four read-only fixture subpaths (`./identity/fixtures`, `./context/fixtures`, `./context/sharing-links-fixtures`, `./rewards/fixtures`) the native SDKs read. `package.json` `exports` is authoritative. `development` condition → `./src/index.ts` (monorepo dev). No `browser` field on purpose — it pointed bundlers (`mainFields: ["browser"]`) at the non-tree-shakeable 39.5 KB IIFE and defeated `sideEffects: false`. CDN consumers fetch `cdn/bundle.js` by URL, not via package resolution.

## Defined Variables (tsdown)
`POSTHOG_HOST`, `POSTHOG_TOKEN`, `SDK_VERSION` — injected at build time; not read from runtime env. The two `POSTHOG_*` values live once in `packages/dev-tooling/src/posthog.ts` (`postHogDefines(stage)`): production stages (`prod`, or containing `production`, as `isProd` in `infra/utils.ts`) bake the production project and any other stage the dev project; this package's `tsdown.config.ts` builds a stageless (beta, local) bundle as `dev`. Events go through the first-party `createPostHogClient` (no posthog-js), personless on the SDK side and keyed by the SDK `clientId`.

## Non-Obvious Patterns
- **Framework-agnostic rule**: NO React/Preact/Vue code here — that belongs in `sdk/react` or `sdk/components`.
- **Pure actions**: no side effects outside `client.request`. Tree-shakeable named exports only.
- **Adding an action requires schema update**: always extend `IFrameRpcSchema` first, or the RPC is not typed end-to-end.
- **CDN bundle is `deps.alwaysBundle: [/.*/]`**: viem + all deps inline. Be conscious of size on every change, and of the ES floor — it is one parse unit.
- **Client is singleton per iframe**: prefer `setupClient` once; don't instantiate repeatedly.

## See Also
Parent `sdk/AGENTS.md` · `sdk/react/AGENTS.md` (hook wrappers) · `sdk/components/AGENTS.md` · `packages/rpc/` (transport) · `apps/listener/` (iframe endpoint).
