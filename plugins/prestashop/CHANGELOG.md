# Changelog

All notable changes to the Frak PrestaShop module are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Add entries under `[Unreleased]` as you work. The release workflow
(`.github/workflows/release-php-plugins.yml`) promotes `[Unreleased]` to the new
version on dispatch.

## [Unreleased]

## [1.2.0] - 2026-12-21

### Added

- **`reward_kind` on the banner, share button and post-purchase.** `reward_kind="subscription"` or `"purchase"` keeps the advertised reward to that kind of order. Leave it out unless the store sells subscriptions. This takes effect once the SDK release that reads it is live.

### Changed

- **`{REWARD}` of a subscription campaign reads "up to …" or "from …".** The amount is the whole plan, so the SDK words it "up to 30 €" ("jusqu’à 30 €" in French) by itself, or "from 10 €" ("à partir de 10 €") when a share of each payment comes on top of it. Text that already says "up to", "from", "jusqu'à" or "à partir de" right before `{REWARD}` is not doubled; the SDK swaps it when it is the wrong one. The README examples no longer write "up to".

## [1.1.4] - 2026-12-08

### Fixed

- **A stored value holding `</script>` or `<!--` can no longer end the module's inline scripts.** The module now writes `<` and `>` as `\u003C` and `\u003E` in the data it prints inside its inline scripts (the shop name, the logo address, the order details sent to the tracker) and in the post-purchase product list. The configuration form already refused such values; this also covers values written another way, such as an import. Text without those characters is printed exactly as before.

### Changed

- **The module gives the Frak SDK your shop's merchant id.** Once your shop is connected to Frak, every page tells the SDK which merchant it is, so the share button can show its reward sooner on a visitor's first page. This takes effect once the SDK release that reads it is live. Your pages make no extra call to Frak for it.

## [1.1.3] - 2026-12-02

### Changed

- **The wallet and the backend are warmed from `<head>`.** The storefront opens both connections while the page parses. On a first visit this saves about 20 ms on the wallet iframe in Firefox and Safari, and on the SDK's merchant lookup in Chrome and Firefox.

## [1.1.2] - 2026-11-25

### Changed

- **Settings page layout.** *Save Settings* moves to a bar that stays at the bottom of the screen while you scroll, and sits at the end of the page once you reach it. The Reward reminder, Component Placements and Ambassador page panels now use the same label-left layout as the other sections. The webhook queue counts show as three tiles, with a red tile when deliveries are parked and the last error in its own block.

### Fixed

- **Webhook secret instructions.** They pointed to *Merchant → Purchase Tracker → PrestaShop*, which the Frak dashboard does not have. They now say to select *Custom* and click *Register* before copying the secret.
- **Placement option help showed `&quot;`.** Placement labels and descriptions were HTML-escaped twice; they now print quotes and ampersands as typed.
- **Settings page kept the previous release's styles after an upgrade.** `admin.css` and `admin.js` were requested at the same URL in every release, so a browser that had cached them kept the old files. Both URLs now end in `?v=<module version>`.

## [1.1.1] - 2026-11-23

### Added

- **Reward reminder setting.** Settings gains a *Reward reminder* checkbox, on by default (`FRAK_REWARD_REMINDER`, unset on shops predating it counts as on, so no upgrade script). It controls the small badge shown to shoppers who earned a reward on the shop but have not created their Frak wallet yet. Turning it off adds `rewardReminder:{enabled:false}` to the `window.FrakSetup` config.

### Changed

- **The SDK loader now downloads while the page is still parsing.** The SDK `<script>` is preceded by `<link rel="modulepreload" href="https://sdk.frak.id/loader.js">` (`FrakUrls::sdkPointerLoader()`), a redirect to the exact loader the pointer shim imports. Before, the loader request only started once the deferred shim ran after the page finished parsing. The tag sits in `<head>`, so on a slow link its 35 KB share bandwidth with the theme's own head resources. Release only once `sdk.frak.id/loader.js` answers a `302`; until then the preload is a wasted 404.

## [1.1.0] - 2026-10-06

Release as 1.1.0 or later: `upgrade/install-1.1.0.php` only runs when the new version is above the installed one, and without it upgraded shops print the CMS tags as text. Wait for a components release that serves `<frak-ambassador>` from `sdk.frak.id` before releasing.

### Added

- **Ambassador page.** Settings → *Create my ambassador page* publishes a CMS page holding `{frak_ambassador}` in every active language ("Devenir ambassadeur" in French, "Become an ambassador" otherwise), and hides the theme's page heading on it with `views/css/ambassador-page.css`. The panel shows the live page (the created one, or a page the merchant built with the tag), offers *Restore* when the created page is inactive, and reads every write back so a failure leaves no page behind (`FrakAmbassadorPage`). Disabling the module sets the created page inactive, enabling republishes it only when the disable step hid it, and uninstalling leaves it inactive with its id kept in `FRAK_AMBASSADOR_PAGE_ID` so a reinstall offers Restore.
- **`{frak_ambassador}`, `{frak_banner}`, `{frak_share_button}` and `{frak_post_purchase}` typed into a CMS page now render their component**, as the README already claimed. `FrakCmsMarkers` swaps them in the `filterCmsContent` hook, reading values as the CMS editor stores them (`&amp;`, `&quot;`, `&nbsp;`). `{frak_ambassador}` is also a Smarty tag. `upgrade/install-1.1.0.php` registers the hook on existing installs.
- **Dev switch for local testing.** `FRAK_ENV` set to `dev` in `config/defines_custom.inc.php` points the SDK, the merchant lookup, the order webhook and the dashboard links at the Frak dev stack, and `FRAK_MERCHANT_DOMAIN` makes the shop act as that merchant domain (`FrakEnv`, `FrakUrls` methods). Settings warns while either is set. With neither set, output is unchanged.

### Changed

- **`FrakUrls` keeps only `CDN_BASE` and `WEBHOOK_PATH_SUFFIX` as public constants.** The origins that differ in dev are private behind methods (`backendBase()`, `merchantResolveUrl()`, `webhookMerchantPrefix()`, `sdkPointerHost()`, `sdkPointerScript()`, `sdkFallbackScript()`, `dashboardOrigin()`). `MERCHANT_RESOLVE`, `WEBHOOK_MERCHANT_PREFIX`, `SDK_POINTER_SCRIPT` and `SDK_FALLBACK_SCRIPT` are gone; custom code reading them must call the methods.

### Fixed

- **Draining the webhook queue no longer crashes when the backend answers 4xx/5xx.** Symfony's `stream()` threw on the first error status, so *Drain queue now* showed an exception page and the cron URL stopped mid-batch. Each row now records the HTTP error and stays queued for retry.
- **The cron URL no longer fails on every order.** It skipped the front controller's setup, so the shop currency was missing and building an order payload threw (`ComputingPrecision::getPrecision()` given null); it now loads the default currency.
- **The settings page no longer fails with a 500 on PrestaShop 9.** `AdminController::l()` no longer exists there; the controller translates through its module instead.
- **`upgrade/install-1.0.8.php` no longer aborts the upgrade of a shop whose hooks are intact.** On PrestaShop 8.2, re-registering `header` throws a duplicate-key error because core checks it through its `displayHeader` alias; each hook is now registered in its own try/catch.

## [1.0.10] - 2026-09-18

### Changed

- **The front-office SDK `<script>` now loads from `sdk.frak.id` (a first-party, 5-minute-TTL pointer at the exact published SDK version) instead of jsDelivr's floating `@frak-labs/components` tag, with an `onerror` fallback to `cdn.jsdelivr.net/.../components@latest/cdn/components.js`.** `FrakUrls` gains `SDK_POINTER_HOST`/`SDK_POINTER_SCRIPT`/`SDK_FALLBACK_SCRIPT`; `FrakFrontend::head()` preconnects both hosts and now emits the `<script>` tag itself, because `FrontController::registerJavascript()`'s `attribute` param only accepts `async`/`defer` and cannot carry `onerror`. `setMedia()` (the `actionFrontControllerSetMedia` hook) is kept but is now a no-op.

### Added

- **The post-purchase `products` attribute now carries product-scope fields.** `FrakOrderResolver::extractProducts()` previously emitted only `title`, `imageUrl` and `link`, so a product-scoped campaign had no line-item data to match against and every scoped campaign matched every product — the sharing page could advertise a reward the order could not earn. Each entry now also carries `sku` (from `order_detail.product_reference`), `productId`, `quantity` and `unitPrice` (`unit_price_tax_incl`). Empty values are omitted rather than sent as empty strings, because an empty-string SKU satisfies `exists`, `neq` and `not_in` and would silently join a negated scope's matched set. The backend identifies a line by `(productId, sku)`: two lines of the same product carrying different combination References stay distinct, while two lines sharing both are merged into one with their quantities and line totals summed.

- **Order webhooks now forward each line item's total as `totalPrice`.** `FrakOrderResolver::getWebhookPayload()` adds an optional `totalPrice` key sourced from `order_detail.total_price_tax_incl` — the line total after specific prices, tax-inclusive, shipping excluded. That is the basis a campaign paying a percentage of the eligible products is computed on; the backend clamps it to the order total. Cart rules (vouchers) are order-level in PrestaShop (`order_cart_rule`), not allocated per line, so they are not reflected in `totalPrice`. `price` is unchanged for backwards compatibility.

### Changed

- **`<frak-button-share>`: the `click_action` attribute has been retired.** `FrakComponentRenderer::SHARE_BUTTON_ATTRS` no longer maps `clickAction => click-action`. The embedded wallet drawer was the last alternative to the hosted sharing page and has been removed SDK-side, so every share CTA now opens the sharing page and the attribute had nothing left to select. No template in the module ever passed it; any custom Smarty template still supplying `click_action` keeps working — the attribute is silently dropped, same as `use_reward`.

## [1.0.9] - 2026-08-04

### Added

- **Order webhooks now forward each line item's product Reference as `sku`.** `FrakOrderResolver::getWebhookPayload()` adds an optional `sku` key to every item in the `POST /ext/merchant/{id}/webhook/custom` payload, sourced from `order_detail.product_reference` (stable at purchase time, unaffected by later edits to the product's Reference) and only included when non-empty. Enables the Frak backend's product-scoped campaigns to match rewards on SKU.

## [1.0.8] - 2026-06-02

### Fixed

- **Upgrade path silently stripped every front-office + webhook hook (legacy → 1.0.4+ went dark).** `FrakInstaller::cleanLeftovers()` step 1 deleted every `ps_hook_module` row for the module *unconditionally*, including when called with `keep_module_row=true` from the upgrade-path convergence guards (`upgrade/install-1.0.1.php`, `upgrade/install-1.0.4.php`). The upgrade scripts only re-register the admin `Tab` + module-access roles after the scrub — never the front-office hooks — so the bump to 1.0.4 stripped `header`, `actionFrontControllerSetMedia`, every `display*` placement, and the webhook hooks (`actionOrderStatusPostUpdate`, `actionOrderSlipAdd`, `actionCronJob`) and never put them back. A shop that ran the legacy `frak-id/prestashop-plugin` (internal version 1.0.0) and upgraded to any 1.0.4–1.0.7 release ended up with the module still showing installed + enabled and a reachable configuration page, but ZERO Frak output on the storefront — no SDK `<script>`, no `window.FrakSetup`, no purchase webhooks. SDK analytics and purchase attribution went silent the instant the upgrade ran, with nothing surfaced where a merchant would look. `cleanLeftovers()` now skips the `hook_module` delete when `keep_module_row=true` (the live-module healing path), so the orphan-row scrub that exists to prevent a 1062 on `authorization_role.slug` no longer takes the module's live hook subscriptions down with it; the install / uninstall paths (`keep_module_row=false`) still scrub as before (install re-registers immediately after, uninstall wants every row gone).
- **`upgrade/install-1.0.8.php` heals shops already broken by the wipe.** The `cleanLeftovers()` gate above stops the bleeding for future upgrades, but shops already broken by 1.0.4–1.0.7 sit at `ps_module.version >= 1.0.4` and will never re-run `install-1.0.4.php` (PrestaShop only runs upgrade scripts whose version falls in the open-closed interval `(db_version, fs_version]`), so they cannot self-heal from the gate fix alone. The new healing script re-registers the full canonical hook set on the bump to 1.0.8. Idempotent via `registerHook()`, so healthy installs pass through untouched.
- **`FrakInstaller::allHooks()` is now the single source of truth for the module's hook set** (`CORE_HOOKS` + `FrakPlacementRegistry::distinctHooks()`). The fresh-install path (`FrakInstaller::install()`) and the `install-1.0.8.php` healing script both register from it, so a hook added in a future release is picked up by both paths automatically instead of drifting between three hard-coded lists. `test/Unit/FrakInstallerTest.php` pins the regression: `cleanLeftovers(keep_module_row=true)` must not emit a `hook_module` delete, `cleanLeftovers(keep_module_row=false)` still must, and `allHooks()` must cover every front-office + plumbing surface.

## [1.0.7] - 2026-05-27

### Changed

- **`<frak-button-share>`: the `use_reward` toggle has been retired.** Whether the live reward amount is fetched and substituted is now driven entirely by the presence of the `{REWARD}` placeholder in the button text — e.g. `{frak_share_button text="Share and earn up to {REWARD}!"}` auto-fetches and substitutes; omitting the placeholder renders the text verbatim with no network call. Removes a footgun where the bare HTML attribute `<frak-button-share use-reward>` deserialised to the empty string under preact-custom-element and never satisfied the SDK's strict `=== true` check, so the placeholder stayed literal on the rendered button. `no_reward_text` is unchanged and continues to take over when the placeholder is present but no reward resolves. `FrakComponentRenderer::SHARE_BUTTON_ATTRS` no longer maps `useReward => use-reward`; the supporting `BOOLEAN_HTML_ATTRS` constant, the `isTruthy()` helper, and their branch in `buildHtmlAttrs()` are gone too. Smarty templates still passing `use_reward=1` keep working — the attribute is silently dropped — but the value has no effect.

## [1.0.6] - 2026-05-18

### Changed

- **Every storefront-visible placement now ships opt-in on a fresh install** (`FrakPlacementRegistry::PLACEMENTS`): `share_product`, `banner_top`, `post_purchase_confirmation`, and `post_purchase_detail` flipped from `default => true` to `default => false`. Installing the module no longer paints any Frak UI on the merchant's shop until they explicitly tick the relevant checkbox in **Modules → Module Manager → Frak → Configure → Component Placements**. Existing installs are unaffected — `FrakPlacementRegistry::seedDefaults()` no-ops when the bundled `FRAK_PLACEMENTS` row already exists, so merchant choices made before the upgrade survive verbatim.

## [1.0.5] - 2026-05-11

### Added

- **Custom image override on `<frak-banner>` and `<frak-post-purchase>`**: both web components now accept an optional `image-url` HTML attribute (`imageUrl` camelCase) that swaps the default gift icon shown on the left of the banner / post-purchase card for a merchant-supplied image. `FrakComponentRenderer::BANNER_ATTRS` and `FrakComponentRenderer::POST_PURCHASE_ATTRS` map `imageUrl => image-url` so every render path automatically forwards the value: the auto-rendered placement hooks (`displayNavFullWidth` / `displayOrderConfirmation` / `displayOrderDetail`) via `FrakDisplayDispatcher`, the Smarty function plugins (`{frak_banner image_url="…"}` / `{frak_post_purchase image_url="…"}`) via `snakeKeysToCamel()`, and any third-party caller invoking the renderer directly. Empty / unset values fall back to the SDK's built-in `GiftIcon`, so existing installs see no visual change. The SDK constrains the image to a fixed slot (40×40 on the banner, 80×80 on the post-purchase) with `object-fit: contain` so over- or under-sized assets render cleanly without breaking the surrounding layout.

## [1.0.4] - 2026-04-29

### Fixed

- **Re-install / upgrade resilience overhaul** — closes a series of compounding install-path failure modes that left merchants with broken installs no admin UI could recover from:
  - **Defensive `install()` / `uninstall()` chains**: every step in `FrakIntegration::install()` and `FrakIntegration::uninstall()` now runs in its own try/catch with aggregated `$ok` reporting, so a single hook-registration hiccup or `parent::uninstall()` mid-flight throw no longer aborts the rest of the cleanup. PrestaShop core's `parent::uninstall()` returns `false` on the first failed sub-step and skips everything after it — that's exactly the half-uninstalled state that produced the 1062 duplicate-key error on every subsequent re-install.
  - **`FrakInstaller::cleanLeftovers($module, [keep_module_row?: bool])`**: best-effort scrub of every row this module is known to leave behind — `hook_module`, `access`, `module_access`, `authorization_role` (matched on `%FRAKINTEGRATION%` to catch both `ROLE_MOD_MODULE_*` and `ROLE_MOD_TAB_*` slugs), `module_shop`, `tab_lang`, `tab`, configuration rows (enumerated via `FrakConfig` constants, NOT `LIKE 'FRAK_%'` to avoid colliding with third-party rows), and finally `ps_module` itself. Called from `install()` BEFORE `parent::install()` to repair partial-install state, and from `uninstall()` AFTER `parent::uninstall()` as belt-and-suspenders. The `keep_module_row` opt is set by upgrade scripts (deleting the `ps_module` row mid-upgrade detaches the module from `runUpgradeModule()`'s controller and breaks every subsequent step).
  - **Cache-staleness fix in `registerTab()` / `unregisterTab()`**: PrestaShop's `Tab::getIdFromClassName()` is request-cached in the in-process `Cache` singleton. The same-request sequence `cleanLeftovers()` (DELETEs `ps_tab`) → `registerTab()` (reads cached pre-DELETE id) was triggering an early return on a phantom row, so the insert never fired and the upgrade reported success with no admin tab, no logger entry, and no path to the configuration page. Both helpers now bypass the cache via a direct `SELECT id_tab FROM ps_tab WHERE class_name = ...`. `cleanLeftovers()` additionally invalidates `Tab::getIdFromClassName_*`, `Module::isInstalled*`, `Module::getModuleIdByName_*`, `Module::isEnabled*`, and `hook_*` cache prefixes at the end of its run as defense in depth for any other helper that might trip on the same staleness pattern.
  - **Silent-failure logging**: every `return false` path in `upgrade/install-1.0.1.php` (steps 4 / 7 / 9), `FrakInstaller::registerTab()`, and the upgrade scripts now writes a diagnostic line to `PrestaShopLogger` (severity 3, surfaces in Advanced Parameters → Logs). Previously `runUpgradeModule()`'s lack of intermediate-script return-value logging meant a step-9 `Tab::add()` failure would flow downstream as a successful-looking upgrade with `ps_module.version` bumped to the next release — actionable root cause now lands in the merchant logs.
  - **Module-level authorization-role parity** (`FrakInstaller::ensureModuleAccessRoles($module)`): replicates PrestaShop core's `Module::install()` inline role-insert logic (`ROLE_MOD_MODULE_FRAKINTEGRATION_{CREATE,READ,UPDATE,DELETE}` rows in `authorization_role` plus matching `module_access` rows linking each new role to every employee profile that already holds the paired `ROLE_MOD_TAB_ADMINMODULESSF_*` access). Closes a parity gap between fresh installs (where `parent::install()` runs the inserts) and upgrade-path installs (where `runUpgradeModule()` never enters `install()`, so `Tab::add()`'s tab-level slugs were the only roles in place). Functionally fine — the module worked — but the BO Permissions panel didn't expose per-action toggles for "install/uninstall/configure this module" on upgrade-path installs. `INSERT IGNORE` on both inserts keeps the helper idempotent for re-runs and convergence-guard calls.
  - **`upgrade/install-1.0.4.php` convergence guard**: re-runs the canonical end-state writes (`cleanLeftovers` → `registerTab` → `ensureModuleAccessRoles`) so shops that landed on a broken intermediate version (notably 1.0.3 with no `ps_tab` row from the cache-bug-induced silent step-9 failure in `install-1.0.1.php`) self-heal on the bump to 1.0.4. The "last upgrade script asserts the canonical end state" pattern — future versions that change the end state should move the convergence guard forward.

## [1.0.3] - 2026-04-29

### Fixed

- **Banner top placement no longer crammed into the header column on the classic theme**: the `banner_top` placement was wired to `displayTop`, which the classic theme renders inside `.col-md-10` next to the desktop logo (`themes/classic/templates/_partials/header.tpl:72-74`) — the banner ended up squeezed between the logo and the search bar instead of spanning the viewport. Switched to `displayNavFullWidth` (rendered as a direct child of `<header>` per the same template, line 86) so the banner reaches the full page width. `upgrade/install-1.0.3.php` unregisters the legacy `displayTop` subscription and registers `displayNavFullWidth` on existing installs; fresh installs pick up the new hook directly via `FrakPlacementRegistry::distinctHooks()`.

## [1.0.2] - 2026-04-29

### Fixed

- **Fatal on order-confirmation / order-detail pages with the post-purchase placement enabled** (`Cannot access protected property FrakIntegration::$context` at `FrakOrderRender.php:98`). `Module::$context` is `protected` in PrestaShop core, so the Smarty assignment in `FrakOrderRender::postPurchase()` could not reach it from outside the Module subclass — the page errored out before any post-purchase markup was emitted. Swapped to `Context::getContext()->smarty->assign(...)` (same request-scoped instance, public API), mirroring the existing `FrakInstaller` workaround for the same visibility constraint. `$module->display(...)` is left untouched (`Module::display()` is public).
- **Hardened `FrakInstaller::install()` and `upgrade/install-1.0.1.php` against the same protected-property shape**: both previously wrote to `$module->_errors[]` (protected) on the missing-Symfony-HttpClient guard path, which would have fataled instead of failing gracefully on any PS install missing the bundled HttpClient. Replaced with `PrestaShopLogger::addLog(..., 3)` + `return false`, matching the rest of the plugin's logger-driven error UX (commit 7431109c9). The upgrade-script edit is intentional even though 1.0.1 is published — merchants upgrading from <1.0.1 still execute that script, so the latent fatal needed to go before it could surface in production. Cold path — PS 8.1+ ships HttpClient via `symfony/symfony` 4.x — but the install + upgrade paths now both degrade cleanly.

## [1.0.1] - 2026-04-29

### Added

- **Shared-hosting diet: drop `doctrine/dbal` + `symfony/cache` + `symfony/lock` + bundled `symfony/http-client`** — together they shipped ~5 MB / ~700 PHP files in the merchant zip. Replaced with:

- **Per-placement merchant options**: the placement registry now declares an optional `options` schema per placement (currently `buttonStyle` for share-button placements — `primary` / `secondary` / `none` Bootstrap preset — and `classname` for banner placements — free-form CSS class string). Resolved values flow from the bundled `FRAK_PLACEMENTS` storage row through `FrakDisplayDispatcher::dispatch()` straight onto the rendered web component as kebab-case HTML attributes. The admin form (`Component Placements` panel) renders a `<select>` or `<input type="text">` per option next to its toggle; submissions go through `FrakPlacementRegistry::setState()` which validates select choices against the schema and trims / length-caps / regex-validates text inputs (default pattern: CSS-class-safe character set). Bundled storage shape evolved from `{id: bool}` to `{id: {enabled, options}}`; `loadStoredMap()` tolerates the legacy boolean shape on read so dev shops upgrading from a pre-options 1.0.x iteration self-heal on the next admin save. `upgrade/install-1.0.1.php` writes the new shape directly when folding legacy `FRAK_PLACEMENT_*` rows in. Adding a new merchant-tunable option is a single schema entry on the placement (declare `type` / `label` / `default` and — for selects — `choices`).
  - **`FrakCache`** — tiny key/value store backed by a new `frak_cache` table via PrestaShop's native `\Db` (~135 lines). The merchant resolver's positive + negative cache surface (~2 keys per host) didn't justify the Symfony Cache PSR-6 ceremony.
  - **`FrakLock`** — wrapper around MySQL `GET_LOCK()` / `RELEASE_LOCK()` (~75 lines). Session-scoped advisory lock auto-releases on PHP shutdown, so a crashed cron drainer never wedges the queue past its TTL — strictly better than the Symfony Lock + DBAL store combo it replaces (no `frak_lock_keys` table, no GC sweep, no method\_exists guard).
  - **`FrakWebhookQueue` migrated to `\Db::getInstance()`** — DBAL's `fetchAllAssociative` / `executeStatement` / parameterised inserts swapped for PS's native `executeS` / `insert` / `update`. Free-form strings go through `pSQL($value, html_ok=true)` to keep the SQL injection surface zero; `null_values=true` wired into `update()` so `markSuccess` actually writes a literal `NULL` (instead of an empty string that would leak into the `last_error IS NOT NULL` filter in `stats()`).
  - **`symfony/http-client` moved to `require-dev`** — PrestaShop 8.x ships `symfony/symfony` 4.4 which includes the full HttpClient component (with `stream()`, `max_duration`, `http_version` — verified against `.cache/prestashop-core/`). Plugin code resolves the namespace via PS's autoloader at runtime; PHPStan still sees it via the dev-only require.
  - **`upgrade/install-1.0.1.php` migrator** drops the legacy `frak_cache` (homegrown pre-1.0.1) + `frak_cache_items` (Symfony Cache adapter) + `frak_lock_keys` (Symfony Lock adapter) tables BEFORE running `sql/install.php`, so the new `frak_cache` schema lands on a clean substrate.
  - **`FrakInfra` shrinks from 273 → 55 lines** — DBAL connection / Cache pool / Lock factory / Lock store / `createInfrastructureTables` / `dropInfrastructureTables` / `reset` all gone; only the cross-cutting `housekeeping()` (cron-tick GC) and `resetAll()` (test helper) survive. Schema lifecycle now lives entirely in `sql/install.php` / `sql/uninstall.php` (one place to add a table).

- **Webhook coverage parity with WC / Magento siblings**:
  - **New `actionOrderSlipAdd` hook** (`FrakOrderWebhook::onOrderSlipAdd`) emits a `refunded` webhook on every credit slip — full refunds, partial refunds, shipping-only refunds, and standard returns alike. Closes a coverage gap: `actionOrderStatusPostUpdate` does NOT fire on partial refunds (the order keeps its pre-refund status; only the credit slip is created), so the previous implementation silently missed every partial refund. Aligns with the WC backend's `refunds[]` rule, Magento's `sales_order_creditmemo_save_after` mapping, and Shopify's `partially_refunded` collapse — the backend's 4-status taxonomy doesn't differentiate full vs partial refunds, and both `refunded` and `cancelled` collapse into the same `cancelForRefund` flow. The `upgrade/install-1.0.1.php` migrator registers the hook on existing installs.
  - **`PS_OS_OUTOFSTOCK_PAID` → `confirmed`** (was `pending`): the merchant has been paid (`paid=1, logable=1` per `install-dev/data/xml/order_state.xml`), the only thing missing is shipping. Treating the transition as `pending` left rewards in limbo until a follow-up state change.
  - **`PS_OS_ERROR` → `cancelled`** (was `pending`): a failed-and-abandoned checkout shouldn't sit forever in the merchant's purchase tracker as `pending`. Routes the transition through `RewardLifecycleOrchestrator::cancelForRefund` immediately.
  - Shared `FrakOrderWebhook::deferDispatch()` private helper extracted from `onStatusUpdate`; reused by `onOrderSlipAdd` so the shutdown-flush + retry-queue machinery has one implementation across both hooks.

- **Production-grade SoC + deduplication pass** across the `classes/` tree:
  - **`FrakInfra` (renamed from `FrakDb`)** — the class never was just a DBAL factory; the rename matches the broader scope (DBAL connection + Cache pool + Lock factory + Lock store). All 30+ call sites updated.
  - **`FrakHttpClient` extracted from `FrakInfra`** — the Symfony HttpClient has no shared state with the database connection; it now lives on its own class. `FrakMerchantResolver` and `FrakWebhookHelper` both pull from `FrakHttpClient::getInstance()` so TLS state warmed by one carries over to the other (HTTP/2 multiplexing on the same TLS connection).
  - **`FrakConfig` typed-accessor class** — every `FRAK_*` Configuration key now lives behind a typed getter/setter on `FrakConfig`. Bundle accessors `getBrand()` (used by frontend + admin) and `getOrderStateIds()` (used by webhook hook) collapse the repeated `Configuration::getMultiple([...])` patterns into one batched lookup. `ensureCronToken()` owns the generate-on-first-install / preserve-on-re-install contract shared by the install path and the upgrade migrator. Mirrors WordPress's `Frak_Settings`.
  - **`FrakUrls` constants class** — single source of truth for `backend.frak.id` (resolver + webhook) and `cdn.jsdelivr.net` (resource hints + SDK script). Prevents drift between the resolver and the webhook helper (both must agree on the same backend host so the shared HttpClient's TLS pool actually reuses).
  - **`FrakOrderHooks` split into `FrakOrderWebhook` + `FrakOrderRender`** — server-side webhook orchestration and client-side rendering live in separate classes. Mirrors the WordPress sibling's `Frak_WC_Webhook_Registrar` (server-side) + `Frak_WooCommerce` render path (client-side) split.
  - **`FrakOrderResolver::getWebhookPayload()` absorbs `FrakWebhookHelper::buildOrderPayload()`** — PrestaShop entity knowledge (`Order` / `Customer` / `Currency` / line items) lives in one resolver. The webhook helper is now a pure transport class. The opaque token is built via a single private helper (`FrakOrderResolver::buildToken()`) called by both `getContext()` (SDK component) and `getWebhookPayload()` (backend webhook), structurally precluding the `secure_key . '_' . id` vs `id . '_' . secure_key` drift the parallel implementations risked.
  - **`FrakWebhookHelper::send/sendBatch` drop the `$token` parameter** — derived from `Order` inside the resolver. `FrakWebhookQueue::enqueue` drops `$token` as well; the `frak_webhook_queue.token` column is removed from the schema entirely (1.0.x is unreleased so no migration is needed).
  - **`FrakLogoUploader` finally wired up in `AdminFrakIntegrationController`** — the helper class was extracted in 1.0.1 but the controller still inlined the validation + move + URL-build logic. The duplicate code is gone (~30 LOC); error codes map to translated strings via a small `mapLogoUploadError()` helper.
  - **`FrakWebhookQueue::TABLE` constant used in `sql/install.php` / `sql/uninstall.php` / `upgrade/install-1.0.1.php`** — the constant existed but the magic string `'frak_webhook_queue'` was concatenated with `_DB_PREFIX_` in 4 places.
  - **`FrakComponentRenderer::JSON_FLAGS` constant** — the `JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE` combo was repeated in `FrakComponentRenderer`, `FrakFrontend`, and `FrakOrderHooks` (now `FrakOrderRender`). One constant.
  - **`FrakInfra::housekeeping()` centralises cron pruning** — `FrakWebhookCron::run()`'s finally block had ~10 lines of `cache()->prune()` + `lockStore()->prune()` with a `method_exists` guard inline. Moved to `FrakInfra::housekeeping()` so the lock-store-availability guard lives next to the lock store factory.
  - **`FrakInfra::resetAll()` for tests** — single call drains every per-request memo across the module (`FrakInfra::reset()` + `FrakHttpClient::reset()` + `FrakUtils::resetCache()` + `FrakWebhookHelper::resetCache()` + `FrakPlacementRegistry::resetCache()`).
  - **Bootstrap `is_array($params) ? $params : []` defensive casts dropped** — PrestaShop hooks always pass arrays per the contract; the casts were paranoid. The `array $params` type hint on `FrakDisplayDispatcher::dispatch()` catches drift loud-and-clear instead of silently no-oping. Bootstrap shrinks from 157 to 153 lines.

- **God-class refactor of `frakintegration.php`**: 651 → 157 lines (76% smaller). Module bootstrap is now a thin router; every `hookXxx()` is a one-line delegator. Logic moved to five surface-based helpers in `classes/`, mirroring the WordPress sibling's `Frak_Frontend` / `Frak_WooCommerce` / `Frak_Shortcodes` split:
  - `FrakInstaller` — install / uninstall lifecycle (CORE\_HOOKS const, hook chain, SQL include, infra-table provisioning, cron token, default seeding). Symmetric uninstall.
  - `FrakFrontend` — `head()` (resource hints + inline `window.FrakSetup`) and `setMedia($context)` (asset-pipeline SDK script registration).
  - `FrakOrderHooks` — `onStatusUpdate($params)` (status → webhook + retry queue), `renderPurchaseTracker($order)` (always-on tracker script), `renderPostPurchase($module, $order, $placement)` (Smarty-wrapped post-purchase card).
  - `FrakDisplayDispatcher` — `dispatch($module, $hook, $params)` (the placement loop + 3-component switch, replaces the legacy `FrakIntegration::dispatchHook()` private method).
  - `FrakSmartyPlugins` — `register($context)` + the three `{frak_*}` static handlers (idempotency flag moved off the Module class).

- **PrestaShop 8.1+ baseline**: dropped 1.7.x compatibility from `ps_versions_compliancy.min`. Lets the plugin lean on the Symfony components PrestaShop 8 ships natively (HttpClient, Cache, Lock) and on Doctrine DBAL for typed queries.

- **Symfony HttpClient on every outbound HTTP path** (`FrakWebhookHelper`, `FrakMerchantResolver`): replaces hand-rolled cURL handles with `\Symfony\Component\HttpClient\HttpClient::create()`. Single-shot dispatch via `request()`, batch dispatch via `client->stream()` for HTTP/2-multiplexed parallel webhook delivery. Connection pooling, DNS reuse, and TLS session reuse come for free; transport errors raise a typed `TransportExceptionInterface` instead of `curl_errno()` integers. Tight timeouts (`timeout` = `max_duration` = 5 s) clamp the worst case on both the order-status hook and the cron drainer.

- **Doctrine DBAL on the webhook queue** (`FrakWebhookQueue`): replaces raw `Db::getInstance()->execute()` plumbing with `Connection::fetchAllAssociative()` / `insert()` / `update()`. Bound params instead of `pSQL()`, structurally precluding SQL injection drift. Single shared connection with the rest of the Frak infra (cache + lock) via `FrakDb::connection()` so the per-request DB connection count stays at PS native + 1.

- **Symfony Cache + Lock for shared infrastructure** (`classes/FrakDb.php`): single factory exposes the DBAL connection, a PSR-6 `DoctrineDbalAdapter` cache pool backed by `frak_cache_items`, and a `LockFactory` over `DoctrineDbalStore` backed by `frak_lock_keys`. Replaces the homegrown `FrakCache` class (deleted) end-to-end — merchant resolver records + negative cache use the cache pool, cron drainer overlap protection uses the lock factory. Battle-tested abstractions, atomic upserts, automatic GC of expired rows.

- **`FrakWebhookHelper::send()` now accepts an optional pre-loaded `Order`**: `hookActionOrderStatusPostUpdate` already loads the order; passing it through skips the duplicate `new Order($id)` round-trip on the merchant's checkout path.

- **Static request-cache primitives**: `FrakPlacementRegistry::isEnabled()` reads through a per-request memo (one bundled-row decode regardless of how many `display*` hooks fire on a page); `FrakWebhookHelper::getCachedSecret()` / `getWebhookUrl()` cache after first lookup so the cron drainer's 25-row loop hits `Configuration::get('FRAK_WEBHOOK_SECRET')` exactly once.

- **Resource hints in the `<head>`**: `dns-prefetch` + `preconnect` to `cdn.jsdelivr.net` so the browser warms the TLS handshake while parsing continues. Mirrors the WordPress sibling's `wp_resource_hints` filter — saves ~100-300 ms TTFB on first SDK paint over mobile networks.

- **`idx_updated` index on `frak_webhook_queue`**: covers `ORDER BY updated_at DESC LIMIT 1` in `FrakWebhookQueue::stats()` (the admin observability panel's "latest error" lookup). Without the index MySQL falls back to a filesort that scales linearly with row count — noticeable on busy queues. Provisioned by `sql/install.php` on fresh installs; `upgrade/install-1.0.1.php` adds it via `ALTER TABLE` for shops that already created the table from an earlier dev iteration without the index.

- **`FrakUtils::currentHost()` per-request memo**: hosts cannot change within a PHP process, so the result is cached after the first call. Removes repeated `Tools::getShopDomain()` + string-trim cost for callers that touch the helper from multiple paths in one request (resolver, webhook helper URL builder, admin renderer). Bonus: regex pair (`#^https?://#`, `#^www\.#`) replaced with `str_starts_with` + `substr` — same result, no regex engine spin-up.

- **AJAX skip in `hookActionFrontControllerSetMedia`**: `registerJavascript` writes into the asset queue that only the full HTML response materialises. AJAX endpoints (cart updates, search-as-you-type, theme JSON polls) never render the queue, so the registration is wasted work. `if (!empty($this->context->controller->ajax)) return;` short-circuits before touching the asset manager — noticeable on chatty themes that fire dozens of XHRs per page lifecycle.

- **`FrakWebhookState` PHP 8.1 enum**: replaces the integer/string `const` constants on `FrakWebhookQueue` with a backed enum. `FrakWebhookState::Pending` / `Success` / `Failed` mirrors the SQL `ENUM` column — `tryFrom()` round-trips DB rows back into typed cases for `FrakWebhookQueue::stats()` so a future column drift surfaces at the boundary instead of silently mis-routing into the default switch arm.

- **Shared HttpClient on `FrakDb::httpClient()`**: the resolver and the webhook helper now pull from one Symfony HttpClient instance memoised on the shared infrastructure factory. TLS state warmed by an earlier `FrakMerchantResolver::resolve()` call carries over to the immediately-following `FrakWebhookHelper::send()` on the same order transition. `'http_version' => '2.0'` hints curl to attempt HTTP/2 multiplexing, which collapses `sendBatch()`'s 25 parallel handles onto a single TLS connection with multiplexed streams instead of N parallel handshakes.

- **`FrakDb::lockStore()` exposes the underlying lock store** so the cron drainer can call `prune()` on it after each tick. Held separately from `lockFactory()` to avoid building a second connection-bound DoctrineDbalStore that would split the GC surface in two.

- **Cron drainer cache + lock GC** (`FrakWebhookCron::run()` finally block): calls `FrakDb::cache()->prune()` and (when available) `FrakDb::lockStore()->prune()` after every tick. Cheap `DELETE` on indexed `expires_at` keeps the `frak_cache_items` and `frak_lock_keys` tables bounded across long-running shops with high webhook-failure rates that accumulate negative-cache rows + stale locks faster than Symfony's probabilistic GC sweeps them.

- **Static memo of `PS_OS_*` order-state ids** (`frakintegration.php`): the values are immutable per shop, so the first `hookActionOrderStatusPostUpdate()` call hydrates a `private static ?array $orderStatusIds` and every subsequent transition in the same request reads from memory instead of paying for a `Configuration::getMultiple()` round-trip.

### Changed

- **Bundled placement storage**: the per-placement `FRAK_PLACEMENT_*` Configuration rows that an unreleased pre-1.0.1 iteration of the module wrote out separately collapse into a single JSON-encoded `FRAK_PLACEMENTS` row. One autoloaded row vs N — `ps_configuration` is loaded entirely into memory on every request, so a smaller payload is real RAM saved per page. One `Configuration::updateValue` per save vs N — admin save is atomic at the storage layer. Mirrors the WordPress sibling's `frak_settings` pattern. Production v0.0.4 shops never wrote the per-placement rows; dev shops on the unreleased layout have their choices migrated verbatim by `upgrade/install-1.0.1.php`.
- **SDK script registration moved to `actionFrontControllerSetMedia` hook**: the `<script src="...">` tag now flows through PrestaShop's native `registerJavascript()` with `attribute: defer` + `position: bottom` + `priority: 200`. Asset-manager-aware (CCC dedupes if another module asks for the same URL) and merchant-controllable via `Performance → CCC`. Mirrors the WordPress sibling's `wp_enqueue_script(..., strategy: defer, in_footer: true)` pattern.
- **`hookActionOrderStatusPostUpdate` hot-path order**: skip-list check (`PS_OS_SHIPPING` / `PS_OS_PREPARATION`) now runs BEFORE the `Order` load. Most state transitions on a busy shop go through `preparation → shipping`, both of which are skipped — the previous code paid for an `Order` instantiation + a `ps_log` write before throwing the result away. `PS_OS_*` lookups batched via `Configuration::getMultiple()` so the 7 individual calls collapse into one autoload-cache walk.
- **Smarty plugin registration is now request-idempotent**: a static `$smartyRegistered` flag short-circuits the `unregisterPlugin` + `registerPlugin` × 3 dance after the first call. PrestaShop news up the module class multiple times per request (header hook, dispatch, admin link); the previous code paid for 6 × N array writes per request.
- **`FrakMerchantResolver` storage moved to the Symfony Cache pool**: the merchant record (`merchant.{host}`) and negative cache (`merchant_unresolved.{host}`) now live in `frak_cache_items` (PSR-6 backed by `DoctrineDbalAdapter`). Negative cache TTL handled natively via `CacheItemInterface::expiresAfter()` instead of a stored unix timestamp + read-side math.
- **Admin controller batch reads**: `Configuration::getMultiple()` for the 4 brand + webhook keys instead of 4 separate calls. `buildPlacementGroups()` reads the bundled placement map once via `FrakPlacementRegistry::getEnabledMap()` instead of N `isEnabled()` calls per render.
- **`hookHeader` no longer renders through Smarty**: the head fragment (resource hints + `window.FrakSetup` config block) is 3 lines of HTML and 2 escaped values, both `json_encode`-safe (covers `<`, `>`, `'`, `"`, control chars, unicode). Returning a `sprintf` directly skips the Smarty parser/render round-trip on every front-office request. `views/templates/hook/head.tpl` deleted. Bonus: `json_encode` produces strictly safer JS-string escaping than Smarty's `escape:'javascript'`.
- **`controllers/front/cron.php` token rejection no longer logged**: bad-token attempts (brute-force scans, misconfigured cron URLs) used to write a synchronous `ps_log` INSERT per attempt at severity 2 (warning). They now exit silently with a 403 — the HTTP status is the machine-readable signal, and merchants who misconfigure the cron URL will see the 403 in their cron tool's output. The `Throwable` catch path still logs to `PrestaShopLogger` at severity 3 (error) for genuine system failures.
- **Admin logo-preview JS moved to `views/js/admin.js` + wired via `setMedia()`**: previously the live logo-preview wiring lived inline in `configure.tpl` (re-shipped on every render) and — due to a missed wire-up — was actually dead code: the static file existed in `views/js/` but no `setMedia()` call referenced it. Fixed by overriding `AdminFrakIntegrationController::setMedia()` to register the file via `addJS()`. Browsers cache it across admin renders and merchants running CSP no longer need `unsafe-inline` for this admin page.
- **PHPStan stubs**: `phpstan-stubs.php` expanded from 52 → 557 lines with hand-written signatures for Configuration, Tools, Validate, Db, Order, Customer, Currency, Image, Tab, Language, PrestaShopLogger, Hook, Context, Link, Smarty, FrontController, the `pSQL` global function, and PS runtime constants (`_DB_PREFIX_`, `_PS_CACHE_DIR_`, etc). Choice of hand-written over `prestashop/php-dev-tools` mirrors the WordPress sibling's `phpstan-bootstrap.php` pattern and avoids a Symfony 4.4 + Twig + ~50 transitive deps footprint just for static analysis. Every PS reference in our code now resolves to a real signature instead of being silenced by the broad `ignoreErrors` patterns the previous setup carried.

### Removed

- **`FrakMerchantResolver::LEGACY_CONFIG_KEY` / `LEGACY_NEGATIVE_CACHE_KEY` constants** + the defensive sweeps that consumed them in `FrakIntegration::uninstall()` and `upgrade/install-1.0.1.php` step 7. The keys (`FRAK_MERCHANT` / `FRAK_MERCHANT_UNRESOLVED_AT`) only ever existed in unreleased pre-1.0.1 iterations of this branch — production v0.0.4 shops never wrote them, and the constants ran straight from "introduced" to "removed" without ever shipping. Dropping ~12 LOC of defensive cleanup across three files.
- **`FrakLogger` + `FrakLogLevel` classes deleted** (~340 LOC + tests): the buffered file logger that wrote to `_PS_CACHE_DIR_/frak/YYYY-MM-DD.log` was overkill for a v1.0 surface. The hot-path concern that justified it (5+ rows per order transition) had already been solved by dropping happy-path logging entirely; what remained were a handful of error-only call sites that now write directly to `PrestaShopLogger` so merchants find them under `Advanced Parameters → Logs` (where they actually look) instead of in a hidden cache file. All log lines are now prefixed `[FrakSDK]` for easy filtering. The merchant-actionable surface collapses to 3 calls: shutdown dispatch crash, parked queue row, and cron crash — all at severity `error`. Mirrors the Magento sibling's PSR-3 approach (`$this->logger->error('[FrakSDK] ...')`) without the buffer machinery.
- **`FrakWebhookQueue::STATE_PENDING` / `STATE_SUCCESS` / `STATE_FAILED` constants**: replaced by the `FrakWebhookState` enum. Internal-only — the SQL `ENUM` column values are unchanged.
- **PHPStan level bumped 0 → 1**: the proper stubs surfaced 5 real issues during the migration — 2 dead `empty()` checks in `processBrandFields()` (always-falsy guards on `strval`-derived strings) and 3 "variable might not be defined" warnings on `$sql` from `include`-defined sql files. All 5 fixed at the call site. CI now catches more drift; previous level 0 + broad ignores effectively disabled most of the analyser.
- **Phpstan return-type covariance fixes**: `FrakIntegration::install/uninstall` now declare `: bool`, `AdminFrakIntegrationController::setMedia` declares `: void`, `FrakIntegrationCronModuleFrontController::init` declares `: void`. The `Module` / `ModuleAdminController` / `Controller` parent stubs declare these return types, so missing them on the children was a real covariance violation — now caught by phpstan instead of silently ignored.

### Removed

- **Per-row `Configuration::get('FRAK_PLACEMENT_*')` lookups**: replaced by the bundled storage row + per-request memo (see Changed → bundled placement storage). Any pre-1.0.1 dev rows are folded into the bundled storage and deleted by `upgrade/install-1.0.1.php`.
- **`PrestaShopLogger::addLog` happy-path spam**: dropped the "Triggered" / "Started" / "Sent successfully" trio that wrote to `ps_log` synchronously per order transition and contained zero actionable information. Failures only log when a queue row is parked after exhausting `MAX_ATTEMPTS` retries — the durable failure record is the queue row itself, exposed via `FrakWebhookQueue::stats()` on the admin panel.

### Added

- **Banner component is now reachable**: previously `FrakComponentRenderer::banner()` existed but no PrestaShop hook ever invoked it. New auto-render placement exposes it on `displayTop` (opt-in by default).
- **Placement registry** (`FrakPlacementRegistry`): single source of truth mapping each component × hook tuple to a `FRAK_PLACEMENT_*` Configuration toggle. Adding / removing a storefront surface is now a one-line registry edit — the install / uninstall / migration / dispatch paths read from the same list. Mirrors the WordPress plugin’s flexibility (block / shortcode / widget / Elementor) using PrestaShop’s native hook + Smarty surfaces instead of a block editor.
- **Smarty function plugins** (`{frak_banner}`, `{frak_share_button}`, `{frak_post_purchase}`): merchants can drop Frak components anywhere in their `.tpl` files or CMS pages without forking the module. Snake\_case attribute keys are normalised to camelCase at the boundary so templates read naturally (`{frak_banner referral_title="..."}`). Mirrors WordPress’s `[frak_*]` shortcodes byte-for-byte.
- **Renderer**: `FrakComponentRenderer::snakeKeysToCamel()` public helper used by the Smarty boundary (and any future surface that arrives with snake\_case input).
- **Admin: placement toggles**: one checkbox per registered placement, grouped by component. Reads / writes the `FRAK_PLACEMENT_*` Configuration rows. Hidden `__present` markers let the controller distinguish “unchecked” from “not in form” so toggles can be turned off.
- **Admin: webhook queue health panel**: surfaces pending / delivered / failed counts, the next-attempt timestamp, and the most recent error from `FrakWebhookQueue::stats()`. New “Drain now” button calls `FrakWebhookCron::run()` synchronously — useful when the cron URL has not been wired up yet, or to flush a backlog after fixing a backend outage.
- **`FrakWebhookQueue::stats()`**: aggregated `(state, count, oldest_pending_at)` snapshot plus the latest non-empty `last_error` row. Two queries total, indexed lookups only, safe to call on every admin render.
- **Admin sidebar entry**: `AdminFrakIntegration` is now registered as a first-class `Tab` under Modules in the back-office sidebar. Daily operational tooling (queue health, Drain queue, Refresh merchant) gets one-click access instead of routing through Module Manager → Configure on every visit, and the Tab gates per-employee access through PrestaShop’s standard Permissions panel.
- **`FrakLogoUploaderTest`** (PHPUnit): six pure-PHP tests covering the extension allowlist, oversize rejection, case-insensitive extension handling, and the `isLocalUrl()` happy-path / foreign-domain / missing-file branches. The `move_uploaded_file()` happy path needs a real HTTP POST context and stays out of unit-test scope.

### Changed

- **Admin form**: collapsed the two separate Save buttons (Brand / Webhook) into a single “Save Settings” submit that also persists placement toggles. Refresh Merchant + Drain Queue moved to a dedicated “Maintenance” panel because they are stateful operations, not config writes.
- **PrestaShop module file layout**: schema lifecycle moved to `sql/install.php` + `sql/uninstall.php`; legacy-options sweep + cron-token provisioning + hook migration moved to `upgrade/install-1.0.1.php` (auto-discovered by PrestaShop on version bump). `index.php` directory-listing stubs added in every shipped directory; `override/` committed as an empty placeholder so the source tree mirrors the released zip layout.
- **Hook registration**: `install()` / `uninstall()` / `upgrade/install-1.0.1.php` now drive their hook lists from `FrakPlacementRegistry::distinctHooks()` instead of hard-coded chains. Removes the “forget to register a hook in three different places” failure mode.
- **Native PrestaShop versioning replaces `FRAK_SETTINGS_VERSION`**: PrestaShop's own `ps_module.version` is now the single source of truth for migration state. Existing v0.0.4 installs run `upgrade/install-1.0.1.php` once (auto-dispatched on first admin load after the version bump), which fixes two gaps the previous in-class sweep missed: the `FRAK_FLOATING_BUTTON_ENABLED` / `FRAK_FLOATING_BUTTON_POSITION` rows and the `displayFooter` hook registration.
- **Admin JS extracted to `views/js/admin.js`**: the logo-preview script that previously lived inline in `configure.tpl` is now a static file loaded via `setMedia()`. Browsers cache it across admin renders (was re-shipped on every render) and merchants running Content-Security-Policy no longer need `unsafe-inline` for this admin page.
- **`FrakLogoUploader` extracted from the admin controller**: file validation (extension allowlist, 2 MB cap) and the `isLocalUrl()` prefix + `file_exists()` guard live in an i18n-agnostic helper class. The controller maps `ERROR_*` codes to translated messages — the helper itself is unit-testable without bootstrapping PrestaShop. `processBrandFields()` shrinks from 47 to 25 lines.
- **Hook registration unified via `CORE_HOOKS` const**: `install()` and `uninstall()` now register both plumbing hooks (`header`, `actionOrderStatusPostUpdate`) and `FrakPlacementRegistry::distinctHooks()` through one `array_merge` loop. One edit covers both paths instead of three independent chains.
- **Dropped per-class `require_once` chain**: composer’s classmap autoload already covers `classes/`, so the eight `require_once` lines in `frakintegration.php` plus six in the admin controller were redundant `stat()` syscalls on every request. Only `vendor/autoload.php` is retained.
- **Lint configs cover migrations**: `phpcs.xml.dist` and `phpstan.neon` now include `sql/` and `upgrade/` so future migration scripts get style-checked and analysed. PHPStan ignore pattern broadened to cover `parent::setMedia()` style “static method” errors on the stubbed `ModuleAdminController`.
- **Runtime uploads gitignored**: only the `.htaccess` security stub stays tracked. The admin controller already calls `mkdir()` lazily on first logo upload, so the runtime path is unchanged.

### Removed

- `FrakIntegration::ensureSettingsMigrated()` + `cleanupLegacyOptions()` + `ensureCronTokenExists()` + `migrateOrderStatusHook()` and the `SETTINGS_VERSION` constant. Migration logic is now in `upgrade/install-1.0.1.php`, dispatched by PrestaShop's native upgrade discovery.
- `FrakWebhookQueue::createTable()` / `dropTable()`. Schema lifecycle lives in `sql/install.php` / `sql/uninstall.php` — single source of truth.

### Fixed

- **Two dead `Configuration::deleteByName()` calls in `uninstall()`**: the `FrakMerchantResolver::LEGACY_CONFIG_KEY` and `LEGACY_NEGATIVE_CACHE_KEY` constants were removed earlier in the [Unreleased] cycle, but the call sites in `FrakIntegration::uninstall()` were not. Calls would have raised `Undefined constant` on every uninstall. The refactor drops both lines (the keys never shipped to production v0.0.4 shops, see the matching CHANGELOG entry above).

- **Webhook signature format**: send `base64_encode(hash_hmac('sha256', $body, $secret, true))` (raw bytes, base64-encoded) instead of the default hex digest, matching the backend's `Buffer.from(sig, 'base64')` decode in `validateBodyHmac`. Hex signatures decoded to a 64-byte buffer (vs the expected 32-byte raw digest) and silently failed verification on every dispatch.

- **Webhook endpoint URL**: switch from `/ext/merchant/{id}/webhook/prestashop` (which was never registered on the backend and 404’d every request) to `/ext/merchant/{id}/webhook/custom`, the existing route whose DTO already matches the PrestaShop payload shape.

### Changed

- **Order status hook**: switch from `actionOrderStatusUpdate` (pre-commit, raced under multistore / high load) to `actionOrderStatusPostUpdate` (post-commit), per the official PrestaShop docs.
- **Webhook timeouts**: tighten cURL request timeout to 5 s and connect timeout to 3 s (was 30 s / 10 s). Worst-case delay on the merchant’s checkout path is now bounded; failures hit the retry queue instead.

### Added

- **Async webhook retry queue** (`FrakWebhookQueue` + `FrakWebhookCron`): the order hook attempts a synchronous send with tight timeouts; any failure (network, non-2xx, exception) is enqueued into a custom `{prefix}frak_webhook_queue` table and retried by a cron drainer with exponential backoff (5 min → 24 h, 5 attempts max). Idempotent re-delivery via the backend’s `(merchantId, externalId, status)` dedupe key.
- **Cron front controller** (`controllers/front/cron.php`): token-guarded (`hash_equals` against `FRAK_CRON_TOKEN`) endpoint that drains the retry queue per tick. The full URL is shown on the admin configuration page so the merchant can wire it into `ps_cronjobs` or a server-level cron job.
- **Settings migrator**: existing installs auto-provision the queue table, generate `FRAK_CRON_TOKEN`, and re-register from the old `actionOrderStatusUpdate` hook to `actionOrderStatusPostUpdate` on first request after upgrade (rolled into the existing v2 settings bump).
- **Initial release of the Frak PrestaShop module.**
- Post-purchase tracker: inline `<script>` fires `window.FrakSetup.core.trackPurchaseStatus({customerId, orderId, token})` on the order-confirmation and customer order-detail pages, with a `frak:client` event fallback for the SDK-not-yet-ready race. Mirrors the WordPress `Frak_WooCommerce::render_purchase_tracker_for_order` flow.
- Post-purchase component: `<frak-post-purchase>` now auto-receives `products` (JSON-encoded line items: title / image URL / product link, capped at 6) on the order-confirmation page so the sharing UI can render product cards out of the box.
- New hook `displayOrderDetail`: customer My-Account → Orders → Detail page now renders the same `<frak-post-purchase>` + tracker pair, keeping attribution working when the merchant lands on the order via the post-checkout email link.
- New `views/templates/hook/post-purchase.tpl` Smarty partial: theme-overridable wrapper for the post-purchase markup. Override path: `themes/<theme>/modules/frakintegration/views/templates/hook/post-purchase.tpl`.
- New `FrakOrderResolver` class: single-pass extraction of customer/order/token context plus product line items from a resolved `Order`, fail-soft on missing images / deleted products. Sibling of the WordPress `Frak_WooCommerce::get_post_purchase_data()` helper.

[Unreleased]: https://github.com/frak-id/wallet/compare/prestashop-1.2.0...HEAD

[1.2.0]: https://github.com/frak-id/wallet/compare/prestashop-1.1.4...prestashop-1.2.0

[1.1.4]: https://github.com/frak-id/wallet/compare/prestashop-1.1.3...prestashop-1.1.4

[1.1.3]: https://github.com/frak-id/wallet/compare/prestashop-1.1.2...prestashop-1.1.3

[1.1.2]: https://github.com/frak-id/wallet/compare/prestashop-1.1.1...prestashop-1.1.2

[1.1.1]: https://github.com/frak-id/wallet/compare/prestashop-1.1.0...prestashop-1.1.1

[1.1.0]: https://github.com/frak-id/wallet/compare/prestashop-1.0.10...prestashop-1.1.0

[1.0.10]: https://github.com/frak-id/wallet/compare/prestashop-1.0.9...prestashop-1.0.10

[1.0.9]: https://github.com/frak-id/wallet/compare/prestashop-1.0.8...prestashop-1.0.9

[1.0.8]: https://github.com/frak-id/wallet/compare/prestashop-1.0.7...prestashop-1.0.8

[1.0.7]: https://github.com/frak-id/wallet/compare/prestashop-1.0.6...prestashop-1.0.7

[1.0.6]: https://github.com/frak-id/wallet/compare/prestashop-1.0.5...prestashop-1.0.6

[1.0.5]: https://github.com/frak-id/wallet/compare/prestashop-1.0.4...prestashop-1.0.5

[1.0.4]: https://github.com/frak-id/wallet/compare/prestashop-1.0.3...prestashop-1.0.4

[1.0.3]: https://github.com/frak-id/wallet/compare/prestashop-1.0.2...prestashop-1.0.3

[1.0.2]: https://github.com/frak-id/wallet/compare/prestashop-1.0.1...prestashop-1.0.2

[1.0.1]: https://github.com/frak-id/wallet/releases/tag/prestashop-1.0.1
