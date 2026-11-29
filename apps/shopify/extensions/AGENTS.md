# extensions/ — Shopify App Extensions

Three extensions deployed separately via `shopify app deploy`. Different tech stack from main app (Liquid + vanilla JS + Preact).

## STRUCTURE

```
extensions/
├── theme-components/           # Theme app extension (Liquid)
│   ├── blocks/
│   │   ├── listener.liquid     # HEAD block: loads Frak SDK, sets global config
│   │   ├── referral_button.liquid  # Share button web component
│   │   ├── banner.liquid       # Referral banner web component
│   │   └── ambassador.liquid   # Ambassador component for v1 `/pages/` pages (the current page is `proxy/ambassador.liquid`)
│   ├── snippets/
│   │   └── frak_reward_kind.liquid  # `reward-kind` attribute from the product's selling plans
│   ├── locales/                # en.default.json, fr.json, plus en.default.schema.json, fr.schema.json (theme-editor labels)
│   ├── assets/customizations.css
│   └── shopify.extension.toml
├── checkout-post-purchase/     # Checkout UI extension (Preact/TSX)
│   ├── src/                    # ThankYou + OrderStatus targets, PostPurchaseCard
│   ├── locales/                # en.default.json, fr.json
│   └── shopify.extension.toml
└── checkout-web-pixel/         # Web pixel extension (TypeScript)
    ├── src/index.ts            # checkout_completed event → POST to Frak backend
    ├── package.json
    └── shopify.extension.toml
```

## DATA FLOW

```
Theme blocks (listener.liquid)
  → Loads the Frak SDK shim from `sdk[-dev].frak.id` (generated literal), jsDelivr as onerror fallback
  → Sets window.FrakSetup.config (env origins, shop metadata, appearance)
  → Reads metafields: frak.appearance, frak.modal_i18n, frak.merchant_id
  → Origins are generated literals (frak:stage region), not metafields
  → Writes merchantId to sessionStorage for the checkout pixel fallback

referral_button.liquid / banner.liquid / ambassador.liquid
  → Renders <frak-button-share> / <frak-banner> / <frak-ambassador> web components
  → The first two add `reward-kind` from the product (`frak_reward_kind` snippet): `requires_selling_plan` → subscription, no selling plan group → purchase, both → none; a block setting overrides it
  → ambassador.liquid has no settings on purpose: its copy and images will come from the business dashboard

checkout-web-pixel
  → Listens for checkout_completed event
  → Reads frak-wallet-interaction-token (sessionStorage) + frak-client-id (localStorage)
  → Bails unless one of them, a merchantId, and order id/customer id/token are all present
  → POSTs {customerId, orderId, token, merchantId} to <backendUrl>/user/track/purchase

checkout-post-purchase
  → Thank You + Order Status targets render PostPurchaseCard
  → Reads shop metafields (merchant_id, appearance) + frak_i18n metaobject
  → Wallet origin comes from the generated src/frakStage.gen.ts, not a metafield
```

## THEME-COMPONENTS

**Block types**: listener (HEAD), referral_button (product section), banner (any section), ambassador (page templates, via `enabled_on`; kept for v1 `/pages/` ambassador pages until the merchant switches to the app proxy page).

**listener.liquid** is the critical block — without it, no Frak SDK loads. Config comes from:

- Block settings (logo, modal language, custom JS, `show_reward_reminder` checkbox — emits `rewardReminder.enabled`)
- Shop metafields (`frak.appearance`, `frak.modal_i18n`, `frak.merchant_id`)
- The generated `frak:stage` region (wallet / backend / SDK origins)
- Shop object (name, logo, locale)

**Customization flow**: merchant configures via Shopify admin metafields → `listener.liquid` reads at render time → passes to Frak SDK via `window.FrakSetup`.

## CHECKOUT-WEB-PIXEL

- Runs in `strict` runtime context
- Privacy: analytics=false, marketing=false, sale_of_data=disabled
- Network access enabled (for backend POST)
- `backendUrl` + `merchantId` come from extension settings; `backendUrl` falls back to `https://backend.frak.id`, `merchantId` to the `frak-merchant-id` sessionStorage value written by `listener.liquid`
- `keepalive: true` on fetch to survive page unload
- Auth: `x-wallet-sdk-auth` (interaction token) and/or `x-frak-client-id` (client id) — at least one is required

## MAIN APP INTEGRATION

Extensions are validated during the onboarding wizard:

- **Step 2**: Web pixel must exist (`webPixel.ts` → `getWebPixel()`)
- **Step 5**: listener block must be active in theme (`theme.ts` → `doesThemeHasFrakActivated()`)
- **Step 6**: referral button must be in the product template (`theme.ts` → `doesThemeHasFrakButton()`)
- **Step 7**: banner block must be enabled somewhere (`theme.ts` → `doesThemeHasFrakBanner()`)

Theme detection works by parsing theme JSON templates and matching block type substrings like `/blocks/referral_button/` and `/blocks/banner/`. The ambassador page is not detected in the theme: it is an app proxy page (`apps/shopify/proxy/ambassador.liquid`) whose state lives in the `frak.ambassador_page` metafield.

## CONVENTIONS

- **Block naming**: snake_case (`referral_button`, not `referralButton`)
- **Locales**: `en.default.json` is source of truth. Match keys when adding translations.
- **Extension API version**: matches main app (`2026-10`): the three extension tomls, both `shopify.app.*.toml` and `ApiVersion.October26` in `app/shopify.server.ts` (and the `proxy.ambassador.test.ts` mock). `check:shopify-api-version` only gates the post-purchase toml against `@shopify/ui-extensions`; keep the rest in step by hand.
- **Post-purchase metafield declarations carry `owner_type = "SHOP"`**: optional on 2026-10, required from 2027-01 (deploys without it are blocked). A new `[[extensions.metafields]]` entry needs one too.
- **Monorepo workspace**: `checkout-post-purchase` and `checkout-web-pixel` are workspaces of `apps/shopify` (`extensions/*`), not of the repo root. `theme-components` has no `package.json` — it is pure Liquid and is not a workspace.

## ANTI-PATTERNS

- **Don't hand-write an origin into a block or extension** — add it to the table in `scripts/stageArtifacts.ts` and let the generator place it, or the value silently survives a stage switch.
- **Don't bypass sessionStorage** — checkout pixel depends on token written by theme blocks.
- **Don't add analytics/marketing tracking** — privacy settings explicitly disable it.

## GOTCHAS

- **Origins are generated into the bundle, never read at runtime**: dev and prod are two separate Shopify apps (`de349…` FrakDev, `87da…` Frak) with two separate `shopify app deploy` runs, so the stage is settled before a file leaves this repo. `scripts/generateStageArtifacts.ts` writes the `frak:stage` region of `listener.liquid` and all of `checkout-post-purchase/src/frakStage.gen.ts`; the deploy scripts run it first. No shop metafield carries an environment, so a cross-stage mix is unrepresentable and nothing merchant-writable reaches a `<script src>`.
- **The committed artifacts must hold the production table, and `bun run lint` enforces it** (`scripts/check-shopify-stage.ts`): `shopify app deploy` uploads the working tree, so a dev or tunnel generation left behind would ship to every merchant of whichever app is targeted. `shopify:dev` deliberately bakes ambient `FRAK_WALLET_URL`/`PUBLIC_BACKEND_URL` (that is how a tunnel reaches a dev store) and leaves the tree dirty — the gate is the reminder. Only `--local` reads ambient env; both deploy paths read the table and nothing else.
- **Changing a stage's origins is now an extension deploy, not a pod rollout**: the table in `scripts/stageArtifacts.ts` is the source of truth for storefronts, `infra/config.ts` for the server. They are separate release channels; a stage whose origins move needs both, plus that stage's `[network_access]` in `shopify.app.{development,production}.toml` (gated by `check:shopify-stage`).
- **Two style surfaces, kept on purpose**: `referral_button.liquid` and `banner.liquid` each ship a `{% style %}` block writing merchant colours onto `.frak-share-button-custom` / `.frak-banner-custom`, while the Frak dashboard serves its own CSS for the same elements with `!important`. The dashboard wins on specificity *and* `!important`, so the Liquid colours are inert whenever dashboard values exist. Retained on purpose (FRA-324, decision D): `listener.liquid` sets `waitForBackendConfig: false`, so components render before the backend config arrives, and the dashboard CSS rides in that config — the server-rendered Liquid rule is the only styling present at first paint. To check whether any storefront applies a custom preset, measure it by reading the rendered `classname` attribute: the `{% style %}` rule is emitted unconditionally, so grepping a page for `frak-banner-custom` matches every store carrying the block and proves nothing.
- **No SDK version pinning**: Frak SDK loaded from CDN without version lock (`@frak-labs/components` = latest). Could break if SDK changes class names or API.
- **CSS class fragility**: `customizations.css` hides `.nexus-modal-provided` — will break if Frak SDK renames the class.
- **Silent failure**: Checkout pixel silently returns if interaction token missing or checkout data incomplete. No error logging, no retry.
