# sdk/components — Compass

Preact-based Web Components (Custom Elements). Hybrid Light DOM / Shadow DOM. CDN-first (ESM split with hashed chunks) + NPM per-component entries.

## Component Matrix
| Element | DOM | Reason |
|---------|-----|--------|
| `<frak-button-wallet>` | **Shadow DOM** | Floating overlay must NOT inherit merchant styles. Tag name does not match the surface: it opens the sharing page |
| `<frak-button-share>` | Light DOM | MUST inherit merchant theme `.button` styles |
| `<frak-open-in-app>` | Light DOM | MUST inherit merchant theme styles (mobile-only renderer) |
| `<frak-post-purchase>` | Light DOM | MUST inherit merchant theme styles; see the `token` note below |
| `<frak-banner>` | Light DOM | MUST inherit merchant theme styles |
| `<frak-reward-reminder>` | **Shadow DOM** | Floating pill that must NOT inherit merchant styles; the loader mounts it itself when the visitor has unclaimed rewards, and `components.rewardReminder.css` is its placement hook |
| `<frak-ambassador>` | Light DOM | MUST inherit merchant theme styles; the `--frak-amb-*` knobs are the supported theming surface, the `frak-ambassador__*` classes best-effort |

## Key Files
- `src/components/{ButtonWallet,ButtonShare,OpenInAppButton,PostPurchase,Banner,Ambassador,RewardReminder}/`
- `src/hooks/useLightDomStyles.ts` — injects base + placement CSS into `<head>`
- `src/styles/sharedBaseCss.css.ts` — the one entry allowed to emit reset/theme CSS
- `src/styles/sharedCss.ts` — `sharedCss` (Shadow DOM), `lightDomBaseCss` (Light DOM), `buildStyleContent()`
- `src/styles/styleManager.ts` — singleton `<head>` injection with dedup
- `src/webcomponent/registerWebComponent.ts` — custom-element registration helper
- CDN entry points: `src/bootstrap/{loader,initFrakSdk,clientReady}.ts` · shim: `src/components.ts`

## Non-Obvious Patterns
- **Specificity ladder (Light DOM)** — order matters:
  - base `:where()` selectors → **0,0,0** (never overrides theme)
  - merchant theme `.button` → **0,1,0**
  - placement CSS `frak-x[placement="hero"] .button` → **0,2,2** (overrides theme)
- **FOUCE prevention**: `frak-*:not(:defined) { display: none !important }` injected at loader init. Merchants loading via `defer`/`async` must add this snippet manually early in `<head>`.
- **Shadow DOM uses `:host { display: contents }`** for layout transparency; inline `<style>` inside shadow root via `buildStyleContent()`.
- **Keyframes are prefixed `frak-`** (e.g., `frak-fadeIn`) to avoid light-DOM collisions.
- **Placement CSS pipeline**: pre-scoped on the backend via LightningCSS (sanitization + scoping + minification) before being injected — don't replicate that pipeline client-side.
- **Custom elements auto-register on import** — `components.ts` import has side effects.
- **CDN uses hashed chunks** — cache-bust is automatic; don't pin chunk names.
- **The shim is an IIFE built by its own tsdown run** (`tsdown.config.shim.ts`, after the loader's), because merchants load it as a classic `<script>` and an ESM bundle's minified top-level names would land in the page's global scope. That run must keep `clean: false`: it writes into the `cdn/` the loader's run just cleaned. The loader's run writes `cdn/shim-preloads.json` (component tag → its chunk and static dependencies, hashed names, from `shimPreloadsFor`), and the shim's run reads it at config load and inlines it as `__FRAK_SHIM_PRELOADS__`; it throws when the file is missing or names a file `cdn/` lacks. The JSON ships with the package, so a published version carries the table its shim was built from. Add a component to the shim by adding a tag → chunk-name entry to `SHIM_PRELOAD_CHUNKS`. `build:watch` builds the shim once and does not rebuild it: its table goes stale after the loader's first rebuild.
- **The shim starts work before the loader arrives, only on a page that names its merchant.** With `FrakSetup.config` set it calls core's `startEarlyRequests` (the rules for "names its merchant" live there, never in the shim; the loader's preload gate, `__frakKnowsMerchant` in `componentPreload.ts`, keeps a narrower page/session-only copy on purpose: it is a string helper and only affects preload timing); when that returns true it adds `<link rel=modulepreload ep>` for each table component present in the document, skipping files already linked (the loader's preload helper skips them too). The shim requests the loader first and does that work after, so nothing ever sits in front of the loader request (a throw from the early work cannot affect it). On a page without a config or merchant id it only imports the loader: starting `/resolve` alone there measured no gain and a later mobile button.
- **The shim imports its own exact version** (`process.env.SDK_VERSION`, this package's `package.json` version, injected in `tsdown.shared.ts`) from jsDelivr, not `@latest`: a browser-cached shim must always resolve a `loader.js` and chunk set that shipped together.
- **`<frak-post-purchase token>` is load-bearing twice**: it feeds `trackPurchaseStatus` AND rides `displaySharingPage` as `checkoutToken`, which is how a buyer with no `frak-client-id` still gets an install link. Dropping it from a plugin's render path silently costs attribution on exactly the ad-blocked buyer the fallback exists for.
- **`<frak-ambassador>` is a conversion terminus, not an SEO surface**: traffic flows `frak.id/brands/[slug]` → merchant page, never back; no FAQPage schema, no `noindex`. The copy rules live in `Ambassador.test.tsx` / `defaults.test.ts`.
- **Any new surface that opens the sharing page must forward `rewardKind`** (`metadata.rewardKind`, then `?rewardKind=` and on to `/install`), or the page ranks different campaigns than the button that opened it. A placement's `rewardKind` always wins over the `reward-kind` attribute (`resolveRewardKind`); `estimated-rewards` takes none.

## Usage
Merchant defaults still load the jsDelivr `@latest` shim; `https://sdk[-dev].frak.id/components.js` is the first-party pointer they move to next (`docs/plans/sdk-cdn-pointer.md`).
```html
<script src="https://sdk.frak.id/components.js" defer></script>
<frak-button-wallet></frak-button-wallet>
<frak-button-share classname="button"></frak-button-share>
```

Try the local build on a live store: `bun run --cwd sdk/components build`, then `bun run --cwd sdk/components try:merchant <store-page-url> [--image <url>|none] [--shot]`. It opens Chrome with the published SDK routed to `cdn/` and stages a merchant page: the store's content gives way to a centred `<frak-ambassador>`, with the merchant's dashboard photo as the hero (the page's `og:image` on a store without Frak) unless `--image` says otherwise. `--shot` saves screenshots at 1280px and 390px to the temp dir instead, from the site header down to the end of the page, with popups and cookie bars hidden. Rewards show only on stores that already use Frak. For a regression check across every live brand, use the `verify-brands` skill (`.pi/skills/verify-brands/`); it serves `cdn/` through the same `scripts/cdnRoutes.ts`.

## See Also
Parent `sdk/AGENTS.md` · `sdk/core/AGENTS.md` · `packages/design-system/AGENTS.md` (Vanilla Extract plugin shared) · `services/backend/` (placement CSS compilation).
