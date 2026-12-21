# Changelog

All notable changes to the Frak WordPress plugin are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Add entries under `[Unreleased]` as you work. The release workflow
(`.github/workflows/release-php-plugins.yml`) promotes `[Unreleased]` to the new
version on dispatch.

## [Unreleased]

## [1.3.0] - 2026-12-21

### Added

- **`reward_kind` on the banner, share button and post-purchase.** `reward_kind="subscription"` or `"purchase"` keeps the advertised reward to that kind of order. Leave it out unless the store sells subscriptions. This takes effect once the SDK release that reads it is live.

### Changed

- **`{REWARD}` of a subscription campaign reads "up to …" or "from …".** The amount is the whole plan, so the SDK words it "up to 30 €" ("jusqu’à 30 €" in French) by itself, or "from 10 €" ("à partir de 10 €") when a share of each payment comes on top of it. Text that already says "up to", "from", "jusqu'à" or "à partir de" right before `{REWARD}` is not doubled; the SDK swaps it when it is the wrong one. The README examples no longer write "up to".

## [1.2.3] - 2026-12-08

### Changed

- **The plugin gives the Frak SDK your store's merchant id.** It is added to the `window.FrakSetup` config once the plugin has looked your store up, which opening Settings → Frak does. The SDK no longer has to look the store up first, so once the SDK release that uses it is live, the share button can show its reward sooner on a visitor's first page. Visitors' pages never trigger the lookup themselves, so until the first lookup the config is the same as before.

## [1.2.2] - 2026-12-02

### Changed

- **The wallet and the backend are warmed from `<head>`.** The storefront opens both connections while the page parses. On a first visit this saves about 20 ms on the wallet iframe in Firefox and Safari, and on the SDK's merchant lookup in Chrome and Firefox.

## [1.2.1] - 2026-11-23

### Added

- **Reward reminder setting.** Settings → Frak gains a *Reward reminder* checkbox, on by default. It controls the small badge shown to shoppers who earned a reward on the store but have not created their Frak wallet yet. Turning it off adds `rewardReminder: { enabled: false }` to the `window.FrakSetup` config.

### Changed

- **The SDK loader now downloads while the page is still parsing.** The `frak-sdk` script tag is preceded by `<link rel="modulepreload" href="https://sdk.frak.id/loader.js">`, a redirect to the exact loader the pointer shim imports. Before, the loader request only started once the deferred shim ran after the page finished parsing. On a throttled Slow 4G profile the listener iframe on two live WordPress stores started 180 to 640 ms earlier. First paint was unchanged; on the store whose largest paint lands at the very end of parsing, LCP moved about 160 ms later, since the loader now downloads alongside the last images. A second, `crossorigin` preconnect to the pointer is printed in `<head>` for that CORS-mode request. Release only once `sdk.frak.id/loader.js` answers a `302`; until then the preload is a wasted 404. `Frak_Sdk_Urls::add_onerror_attribute()` is renamed `filter_sdk_tag()`.

## [1.2.0] - 2026-10-06

### Added

- **Ambassador page.** A *Frak Ambassador* block and a `[frak_ambassador]` shortcode render `<frak-ambassador>`, the full-page referral landing, with no content settings: its text and images come from the Frak business dashboard. Settings → Frak gains an *Ambassador page* row that creates and publishes the page in one click (titled "Become an ambassador", or "Devenir ambassadeur" on a French site), wide on block themes and on a full-width template where a classic theme has one. The row recognises a page you built yourself with the block, the shortcode, the element or an Elementor widget, and brings the created page back if it was unpublished or trashed instead of creating a second one. Requires a `@frak-labs/components` release that includes the ambassador page.

- **Dev switch for local testing.** Two optional `wp-config.php` constants: `FRAK_ENV` set to `dev` points the SDK, the merchant lookup, the WooCommerce webhook, the wallet and the dashboard links at the Frak dev stack, and `FRAK_MERCHANT_DOMAIN` makes the site act as a registered merchant domain. Settings → Frak shows a notice while either is set. The cached merchant remembers which stack it came from, so removing `FRAK_ENV` re-resolves the production merchant on the next admin page.

## [1.1.11] - 2026-09-18

### Added

- **The post-purchase `products` attribute now carries product-scope fields.** `Frak_WooCommerce::extract_order_products()` previously emitted only `title`, `imageUrl` and `link`, so a product-scoped campaign had no line-item data to match against and every scoped campaign matched every product — the sharing page could advertise a reward the order could not earn. Each entry now also carries `sku` (variation-level, the field variant scoping keys on), `productId`, `quantity` and `unitPrice`. Empty values are omitted rather than sent as empty strings, because an empty-string SKU satisfies `exists`, `neq` and `not_in` and would silently join a negated scope's matched set.

  `productId` is the *parent* product id (`WC_Order_Item_Product::get_product_id()`), matching the id the order webhook already sends, so a `productId` scope resolves identically on the display and payout paths. `unitPrice` is post-discount and tax-**exclusive** (`get_total()` divided by the quantity), which is exactly what WooCommerce's REST serializer puts in `line_items[].price` and therefore what the backend evaluates a `unitPrice` scope against — the two paths have to agree or a scope advertises on the product page and then fails to pay.

- **WooCommerce order webhooks now forward each line item's discounted total as `total` and `total_tax`.** `Frak_WC_Webhook_Registrar::strip_line_items()` projects line items down to an allow-list, which dropped both fields before the payload left the store. The backend sums them into the basis a campaign paying a percentage of the eligible products is computed on: `total` is the line amount net of discounts and `total_tax` the tax charged on it, so the basis matches what the customer actually paid. Without them the backend falls back to `price * quantity`, which is tax-exclusive and so understates a tax-inclusive order total. Both are forwarded only when non-empty, matching how `sku` is handled; `total_tax` is absent on stores that charge no tax, and the backend treats a missing tax as zero.

### Changed

- **The SDK script now loads from `sdk.frak.id` instead of jsDelivr's floating `@frak-labs/components` tag.** jsDelivr caches that tag for 7 days in the browser, so a release could take up to a week to reach a returning visitor. The pointer refreshes every 5 minutes and falls back to the jsDelivr shim via `onerror` if it is ever unreachable, on the frontend script, the block-editor script, and the Gutenberg iframe injector. Resource hints (`dns-prefetch`/`preconnect`) now warm both hosts.

- **The share button's *Click action* setting has been removed entirely** from every editor (Gutenberg block, classic widget, Elementor, Divi) along with the `click_action` shortcode attribute. The embedded wallet drawer was the last alternative to the hosted sharing page and it has now been retired SDK-side, which left the dropdown with a single choice. Every share CTA opens the sharing page, so there is nothing left to pick.

  Nothing breaks for existing content: the `clickAction` block attribute and the `click_action` shortcode attribute are simply no longer read, so saved posts, widgets, Elementor pages and Divi layouts render exactly as before — the same way `use_reward` was retired. `Frak_Component_Renderer::SHARE_BUTTON_ATTRS` no longer maps `clickAction => click-action`, so the attribute stops being emitted on `<frak-button-share>`.

## [1.1.10] - 2026-08-04

### Added

- **WooCommerce order webhooks now forward each line item's product SKU.** `Frak_WC_Webhook_Registrar::strip_line_items()` previously dropped the `sku` field that WooCommerce's REST v3 serializer already attaches to every line item before the `woocommerce_webhook_payload` filter runs. The field is now forwarded conditionally (only when WooCommerce reports a non-empty SKU for the item), keeping the payload sparse and matching the Frak backend's optional `sku` field, so product-scoped campaigns can match purchases by SKU.

## [1.1.9] - 2026-06-02

### Added

- **Divi 4 Builder integration: three native modules (Frak Banner, Frak Share Button, Frak Post-Purchase) with full Visual Builder support.** Merchants on a Divi theme find the Frak components in the module list (search "Frak") and edit them in the Visual Builder, mirroring the Gutenberg blocks / Elementor widgets 1:1. All rendering goes through the shared `Frak_Component_Renderer` so every surface emits identical `<frak-*>` markup, and registration is gated on `et_builder_ready` so non-Divi sites pay nothing. Code lives under `includes/divi/`.
  - **Full VB support (`$vb_support = 'on'`)** via React "twins" registered through Divi's `et_builder_api_ready` JS API — instant live preview, no "module has no React component" notice. The twins (`includes/divi/builder-modules.js`) are thin, no-build `React.createElement` wrappers over the same `<frak-*>` web components; the PHP `render()` still drives the public frontend.
  - **Banner *Editor preview → Disabled*** option to suppress the builder preview, so a banner in a global header / footer / template doesn't paint on every edited page (frontend unaffected).
  - Editor-only plumbing: SDK loaded render-blocking in `<head>` and `waitForBackendConfig` flipped off in the builder so `<frak-X preview>` paints immediately; design-tab options disabled (SDK ships its own styles); PHPStan stubs for the Divi classes.
- **Auto-inject the Frak Banner at the top of every page (opt-in).** New **Automatic Display → Banner** toggle under *Settings → Frak*. When enabled, the plugin hooks `wp_body_open` and emits `<frak-banner>` right after the opening `<body>` tag on every frontend page, so merchants can run the referral / in-app-browser banner site-wide without dropping the block, shortcode, or widget on each template (handy on theme/page builders where editing the global header is painful). Rendering goes through the shared `Frak_Component_Renderer::banner()`, so the markup matches every other surface; the banner auto-hides when there is no referral or in-app context, so it stays inert on ordinary page views. Emitted at most once per request. Persisted as a new `auto_render_banner` boolean inside the bundled `frak_settings` option (default off); no migration needed because `Frak_Settings::all()` merges the default at read time. No hook is registered when the toggle is off, and themes that don't implement `wp_body_open()` simply skip it.
- **Auto-render the Frak Post-Purchase card on the WooCommerce thank-you page (opt-in).** New **Automatic Display → Post-Purchase** toggle under *Settings → Frak* (shown only when WooCommerce is active). When enabled, the plugin hooks `woocommerce_thankyou` (priority 20, after WooCommerce's own order-details output) and emits `<frak-post-purchase>` automatically — so merchants on theme/page builders that make the thank-you step painful to edit without wiping its content (Divi, etc.) get the share-and-earn card with zero template edits. Rendering goes through the shared `Frak_Component_Renderer::post_purchase()`, so the WooCommerce order context (`customer-id` / `order-id` / `token` + product line items) is auto-injected exactly as it is for the block / shortcode / widget surfaces. The card is emitted at most once per request and is independent of the always-on inline `trackPurchaseStatus` tracker (the SDK is idempotent on the `(customerId, orderId, token)` triple, so both surfaces firing is intentional). Persisted as a new `auto_render_post_purchase` boolean inside the bundled `frak_settings` option (default off); no migration is needed because `Frak_Settings::all()` merges the default at read time. Stores that keep the toggle off — or that place the block / shortcode / widget themselves — pay zero extra per-request cost (no hook is registered).

### Changed

- **Reworked the *Settings → Frak* admin page for clarity and to prevent silent loss of unsaved edits.** The page now opens with a read-only **Connection** panel (merchant status, domain, merchant ID, *Refresh Merchant*) kept outside the settings form so its page-reloading action is visually separate from saved settings; the editable settings follow in a clearer order — **Branding** (app name, logo), **Automatic Display** (banner / post-purchase toggles), **Purchase Tracking** (webhook secret + WooCommerce webhook health, with the merchant/site-info rows that used to live here relocated to the Connection panel). The bottom *Save Settings* button is replaced by a **sticky save bar** that stays reachable while scrolling and highlights with an "unsaved changes" hint once any field is edited. A `beforeunload` guard warns before navigating away with unsaved edits, and the *Refresh Merchant* / *Set up / Sync webhook* AJAX buttons (which reload the page) now prompt for confirmation when the form is dirty — previously they silently discarded any typed-but-unsaved changes, including a freshly pasted webhook secret. No settings keys or save semantics changed: the save button keeps `name="submit"` so the existing POST handler is untouched.

## [1.1.8] - 2026-05-27

### Changed

- **Frak Share Button: the "Show potential reward" toggle has been retired across every WordPress surface.** Whether the live reward amount is fetched and substituted is now driven entirely by the presence of the `{REWARD}` placeholder in the button text — type `Share and earn up to {REWARD}!` and the SDK auto-fetches and substitutes; omit the placeholder and the button renders the text verbatim with no network call. This removes a footgun where the bare HTML attribute `<frak-button-share use-reward>` deserialised to the empty string under preact-custom-element and never satisfied the SDK's strict `=== true` check, so the placeholder stayed literal on the rendered button. The companion `Fallback text (no reward)` field is unchanged and continues to take over when the placeholder is present but no reward resolves; it's now always editable rather than gated behind the removed toggle.
  - `frak/share-button` Gutenberg block: dropped the `useReward` boolean attribute (`includes/blocks-manifest.php`) and the matching `ToggleControl` in the inspector (`includes/blocks/share-button/editor.js`). The editor preview no longer spreads `use-reward` into the live `<frak-button-share>` props.
  - `[frak_share_button]` shortcode: dropped the `use_reward` parameter (`includes/class-frak-shortcodes.php`). Existing shortcode invocations carrying `use_reward="1"` keep working — the attribute is silently dropped by `shortcode_atts()` rather than triggering an error — but the value has no effect; merchants should switch to embedding `{REWARD}` in `text`.
  - Sidebar widget (`Frak_Share_Button_Widget`): dropped the **Show potential reward** checkbox.
  - Elementor widget (`Frak_Elementor_Share_Button_Widget`): dropped the **Show potential reward** SWITCHER and the now-unnecessary `condition` gate on the fallback-text control.
  - `Frak_Component_Renderer::SHARE_BUTTON_ATTRS` no longer maps `useReward => use-reward`; the supporting `BOOLEAN_HTML_ATTRS` constant and its branch in `build_html_attrs()` are gone too (the parallel `TRUE_VALUED_HTML_ATTRS` path used by `<frak-banner allow-inapp-redirect>` is untouched).

## [1.1.7] - 2026-05-20

### Changed

- **`<frak-banner>` in-app browser redirect is now opt-in across every WordPress surface.** Until now the banner auto-switched to its "Open in your browser" prompt whenever the request originated from Instagram / Facebook's in-app browser. That escape hatch existed because WebAuthn / passkey APIs are unavailable inside those WebViews; with the SDK's anonymous-id flow now covering referral tracking, arrival attribution, purchase webhooks and `sendInteraction` without a passkey, that prompt fires unnecessarily on most placements. The new `<frak-banner allow-inapp-redirect="true">` attribute gates the behaviour and defaults to `false` — enable it only on surfaces that actually drive users into a WebAuthn-bound action (login, transaction signing, SIWE authenticate). The underlying merge-token (`?fmt=`) plumbing in `@frak-labs/core-sdk` and `apps/listener` is unchanged; only the auto-trigger on the merchant-side component is now opt-in.
  - Gutenberg block (`frak/banner`): new **Allow in-app browser redirect** `ToggleControl` in the *In-app browser mode* inspector panel. New `allowInappRedirect: boolean` block attribute (default `false`); mirrored in `includes/blocks-manifest.php` (the source of truth on WP 6.7+). The editor preview forwards `allow-inapp-redirect="true"` to the live `<frak-banner>` web component only when the toggle is on, otherwise the attribute is stripped entirely so the SDK's `=== "true"` check correctly opts out.
  - Shortcode: `[frak_banner allow_inapp_redirect="1"]` (snake\_case is normalised to camelCase by `Frak_Component_Renderer::snake_keys_to_camel()`; the renderer's existing `is_truthy()` helper accepts `1 / true / yes / on`).
  - Sidebar widget (`Frak_Banner_Widget`): new **Allow in-app browser redirect** checkbox field in the widget admin form. Persisted as a real PHP boolean via `Frak_Widget_Base::update()`'s `checkbox` branch.
  - Elementor widget (`Frak_Elementor_Banner_Widget`): new `Controls_Manager::SWITCHER` control in the *In-app browser mode* section with `return_value: 'true'` and default `''`, so the on-state emits the literal string `"true"` the renderer + SDK both expect and the off-state collapses to empty (and is therefore dropped by `build_html_attrs()`).
  - `Frak_Component_Renderer::BANNER_ATTRS` maps `allowInappRedirect => allow-inapp-redirect`. A new `TRUE_VALUED_HTML_ATTRS` constant (parallel to the existing `BOOLEAN_HTML_ATTRS` for bare-presence toggles like `use-reward`) handles attributes that must emit as `name="true"` when truthy and skip entirely when falsy — needed because `preact-custom-element` deserialises bare HTML attributes to the empty string in the DOM, and the `<frak-banner>` SDK runtime treats only the literal `"true"` (alongside the JSX `true` boolean) as on.

### Fixed

- **`includes/blocks-manifest.php` now mirrors the `imageUrl` attribute on both `frak/banner` and `frak/post-purchase`.** v1.1.6 added the `imageUrl` block attribute to both `block.json` files but the companion entries were missed in the pre-computed manifest, which is the source of truth for {@see wp\_register\_block\_metadata\_collection()} on WP 6.7+. The discrepancy was masked in practice because WP also reads `block.json` from disk as a fallback when an attribute key is missing from the manifest, but kept the manifest's documented contract ("pre-computed copy of every bundled block.json") broken. Both entries are now present so WP 6.7+ resolves the attribute defaults from memory without round-tripping to disk.

- **Image override now picks from the Media Library on every WordPress surface.** v1.1.6 shipped the merchant-supplied image override as a plain URL text input on the Gutenberg blocks, sidebar widgets, and Elementor widgets, which forced merchants to paste a raw URL and offered no drag-and-drop upload path. Replaced with the canonical WordPress image-picker patterns so uploading, replacing, or selecting an existing asset is a one-click flow that opens the standard Media Library modal (drag-and-drop file upload happens inside that modal). Stored attribute name (`imageUrl` / `image-url`) is unchanged, so existing saved values continue to render and any plugin author calling `Frak_Component_Renderer::{banner,post_purchase}()` directly sees no API change.
  - Gutenberg blocks (`frak/banner`, `frak/post-purchase`): the **Image** inspector panel now renders a `MediaUpload` (wrapped in `MediaUploadCheck` so non-uploader roles see a no-op) with a single secondary `Button` whose label toggles between **Upload or select image** and **Replace image** based on whether a URL is currently set. The block canvas already renders the live `<frak-banner preview>` / `<frak-post-purchase preview>` web component with the selected `image-url` so an additional inspector-panel preview thumbnail was dropped as duplicate visual.
  - Sidebar widgets (`Frak_Banner_Widget`, `Frak_Post_Purchase_Widget`): the **Image** field's schema type changed from `url` to a new `media` field type on `Frak_Widget_Base`. The widget admin form renders a thumbnail preview, a URL input (kept editable so merchants can paste a CDN URL without round-tripping through the Media Library), an **Upload or select image** button, and a **Remove** button. A new `admin/js/widget-media.js` (enqueued via `Frak_Widgets::enqueue_media_picker()` on `widgets.php` and `customize_controls_enqueue_scripts`, gated on the page hook so unrelated admin screens pay zero JS cost) wires the picker button to `wp.media()` and rebinds on the `widget-added` / `widget-updated` jQuery events because `WP_Widget` rerenders the form fragment after every AJAX save and detaches the previous handlers. `wp_enqueue_media()` is called via the same gate so the media JS isn't loaded outside widget surfaces.
  - Elementor widgets (`Frak_Elementor_Banner_Widget`, `Frak_Elementor_Post_Purchase_Widget`): the `imageUrl` control switched from `Controls_Manager::TEXT` to `Controls_Manager::MEDIA` with `'media_types' => array( 'image' )`. MEDIA controls return `array( 'id' => int, 'url' => string )`; `render_component()` collapses that to the scalar string the renderer expects with inline `$attrs['imageUrl'] = (string) ( $attrs['imageUrl']['url'] ?? '' )` (matching Elementor's own convention in `includes/widgets/image.php`). PHPStan's stub for `\Elementor\Controls_Manager` gained the missing `MEDIA` constant so static analysis stays green without loading Elementor itself.

## [1.1.6] - 2026-05-11

### Added

- **Custom image override on `<frak-banner>` and `<frak-post-purchase>`**: every Frak surface now exposes a new optional **Image URL** control that swaps the default gift icon shown on the left of the banner / post-purchase card for a merchant-supplied image. Wired through the underlying SDK `imageUrl` prop (HTML attribute `image-url`) added in `@frak-labs/components`. The SDK constrains the image to a fixed slot (40×40 on the banner, 80×80 on the post-purchase) with `object-fit: contain` so over- or under-sized assets render cleanly without breaking the surrounding layout. Empty / unset values fall back to the SDK's built-in `GiftIcon`, so existing posts and configurations see no visual change.
  - Gutenberg blocks (`frak/banner`, `frak/post-purchase`): new **Image** inspector panel with a live editor preview that reflects the configured URL.
  - Shortcodes: `[frak_banner image_url="…"]` and `[frak_post_purchase image_url="…"]` (snake\_case is normalised to camelCase by `Frak_Component_Renderer::snake_keys_to_camel()`).
  - Sidebar widgets (`Frak_Banner_Widget`, `Frak_Post_Purchase_Widget`): new **Image URL** field exposed on the widget form (`url` input type for browser-side validation).
  - Elementor widgets (`Frak_Elementor_Banner_Widget`, `Frak_Elementor_Post_Purchase_Widget`): new **Image** content section with a TEXT control flagged `dynamic` so Elementor Pro users can wire ACF / query parameters / other dynamic data sources into the URL.
  - `Frak_Component_Renderer::BANNER_ATTRS` and `Frak_Component_Renderer::POST_PURCHASE_ATTRS` map `imageUrl => image-url`, so any plugin author calling the renderer directly automatically forwards the value with no extra wiring.

## [1.1.5] - 2026-05-06

### Added

- Funnel-builder compatibility layer (`Frak_Funnel_Compat`): detects FunnelKit (Funnel Builder + One-Click Upsell + Aero Checkout) and CartFlows thank-you contexts and ensures the inline `trackPurchaseStatus` script fires there, even when those plugins bypass WooCommerce's standard `woocommerce_thankyou` hook. Without this safety net the WC webhook records the order in `pending_claim` state and **no reward is ever issued** — unlike Shopify (which rides the Frak `clientId` through cart attributes back into the webhook), WooCommerce webhooks are blind to the browser identity, so the browser-side claim is mandatory for reward attribution. New class self-gates on `class_exists` for the funnel plugins, so installs running stock WooCommerce pay zero per-request cost (registration short-circuits before any hook is added).
  - Layer 1: `wfocu_custom_purchase_tracking` — FunnelKit's canonical tracking action, fires on the standard FunnelKit thank-you AND after every successful WFOCU one-click upsell offer. We resolve the order from the payload's `transaction_id` and re-pull authoritative customer-id / order-key from WooCommerce so the emitted token stays canonical regardless of what FunnelKit hands us.
  - Layer 2: `wp_footer` fallback that detects funnel TY contexts the WC hook chain misses. FunnelKit Funnel Builder steps gate on `wffn_is_thankyou_page()` and resolve the order id from the WooCommerce session's `order_awaiting_payment` slot (set by `WC_Checkout::create_order` and cleared on `template_redirect` once the order is paid — funnel TY steps render inside that window), falling back to standard `?wc_order=` / `?key=` query vars for redirect-style flows. CartFlows steps prefer the public `_is_wcf_thankyou_type()` helper (with a direct `cartflows_step` post-type + `wcf-step-type` meta probe as a fallback for white-label forks) and read the order id from the canonical `?wcf-order=` / `?wcf-key=` query pair that CartFlows's own `secure_thank_you_page()` already validates upstream. Every URL-derived order id is passed back through a defence-in-depth `validate_order_id_against_url_key()` check that re-confirms the URL key matches `$order->get_order_key()` before emission, mirroring WC's anti-enumeration check on the standard `order-received` endpoint.
  - Layer 3: per-order idempotency latch — `Frak_WooCommerce::render_purchase_tracker_for_order()` keeps a `$emitted_order_ids` set and short-circuits when the same order id has already been rendered earlier in the request, so any combination of `woocommerce_thankyou`, `woocommerce_view_order`, `wfocu_custom_purchase_tracking`, and the `wp_footer` fallback firing on the same request still emits at most one `<script id="frak-purchase-tracker-inline-{order_id}">` tag per order. Different order ids in the same request each get their own emission — required for WFOCU final TY pages that can carry both a parent order and an upsell child order, where a single boolean latch would have left the second order stuck in `pending_claim`. Surfaces via `Frak_WooCommerce::has_emitted_tracker_for_order( int $order_id )` for compat layers that want to skip resolution work when the standard path has already covered the order. URL-derived order ids on funnel TY pages additionally pass through `Frak_Funnel_Compat::validate_order_id_against_url_key()`, which mirrors the `?key=` anti-enumeration check on the WC `order-received` endpoint so a buggy custom template that bypasses CartFlows's `secure_thank_you_page()` gate still can't leak a different order's `customerId` via the inline script. Backend `trackPurchaseStatus` is itself idempotent on `(merchantId, orderId, token)` so the latch is about HTML hygiene + parse cost on top of the per-order correctness guard.
  - Layer 4: "FunnelKit / CartFlows detected" notice on `Settings → Frak → Purchase Tracking` so the merchant knows browser-side tracking is auto-wired AND is nudged to drop the Frak Post-Purchase block on the funnel step for the most resilient attribution path (the component fires the same call from its own `useEffect`, doubly covering custom templates that overlap neither hook).
- WooCommerce webhook payload PII filter: hooked `woocommerce_webhook_payload` (priority `99`, `4` accepted args) on the Frak-owned `order.updated` webhook to strip the outgoing body down to the field-set the backend `WooCommerceOrderUpdateWebhookDto` actually declares before WooCommerce signs it. Customer billing/shipping addresses, email, phone, customer notes, IP, user agent, payment method title, the free-form `meta_data` bag, tax/shipping/fee lines, `_links`, `parent_id`, `created_via`, `cart_hash`, and per-item `sku` / `meta_data` / variation ids / tax breakdowns are all dropped at the source — they never leave the merchant's site, never reach `https://backend.frak.id`, and never sit in WC's webhook delivery log either. Allow-list (not deny-list) by design: any PII field WooCommerce or another plugin adds to the order payload in the future is dropped automatically until it's explicitly opted-in here. Kept fields mirror the published DTO contract — order `id` / `status` / `total` / `currency` / `date_created_gmt` / `customer_id` / `order_key` / `transaction_id`, optional `date_modified_gmt` / `date_completed_gmt` / `date_paid_gmt` only when the source emits them, line items reduced to `id` / `product_id` / `quantity` / `price` / `name` / `image.{id,src}`, and `refunds[]` reduced to `id` / `total` (+ `reason` only when present). Two gates prevent collateral damage: the filter early-returns unless `webhook_id === get_option('frak_wc_webhook_id')` so unrelated webhooks on the store keep their full default payload, and unless `resource === 'order'` so the unsigned `webhook_id=N` ping body and any non-order resource pass through untouched. Late priority `99` is deliberate so any other plugin filtering `woocommerce_webhook_payload` sees the full WC-built shape during its own filtering pass and our narrowing happens last — meaning PII other plugins inject at lower priority is also dropped before HMAC signing. Wired through a new `Frak_WC_Webhook_Registrar::init_payload_filter()` registered separately from the existing `init()` because webhook delivery is synchronous from `woocommerce_update_order` and that trigger fires in whichever request mutated the order — frontend checkout completion, admin order edit, REST/CLI scripted update, Action Scheduler cron run — so the filter needs to live in every context. The existing option-update hooks in `init()` stay admin/CLI/cron-only since those are the only contexts where `frak_webhook_secret` / `frak_merchant` / `home` / `siteurl` actually mutate. `Frak_Plugin::init()` now calls `init_payload_filter()` unconditionally when WooCommerce is active, before its existing context branches.
  - `coupon_lines[]` forwarded for future analytics use (campaign-aware reward weighting, code-specific attribution): each entry is reduced to `id` / `code` / `discount` and the rest of WooCommerce's native coupon-line shape — `discount_tax`, the `taxes` breakdown, and the per-item `meta_data` bag — is dropped at the plugin edge. Personalised coupon codes can theoretically embed customer hints (`JOHN-DOE-25`, gift-card recipient emails on `meta_data`), so the projection follows the same allow-list discipline as the rest of the filter: only the three fields the published `WooCommerceOrderUpdateWebhookDto` declares cross the wire. The backend handler does not consume `coupon_lines` today; the field is forwarded so when reward attribution wants to weight by coupon code or skip rewards on stacked discounts, the data is already flowing through HMAC-signed deliveries. Implemented in a new private `Frak_WC_Webhook_Registrar::strip_coupon_lines()` projector mirroring `strip_refunds()` / `strip_line_items()` for parity, and forwarded only when the source payload emits a `coupon_lines` array (no empty placeholder when no coupon was applied).

## [1.1.4] - 2026-05-04

### Added

- Plugin list quick-link: a **Settings** action link now sits next to *Activate / Deactivate* on `wp-admin/plugins.php`, mirroring the WooCommerce convention. Wired through the standard `plugin_action_links_{basename}` filter inside `Frak_Admin::init()` (admin-only context) and points at the existing `options-general.php?page=frak-settings` slug — zero impact on frontend / cron / WP-CLI request paths.

## [1.1.3] - 2026-05-04

### Added

- Native Elementor widget support: Banner, Share Button, and Post-Purchase are now first-class Elementor widgets, surfaced in the panel under a dedicated **Frak** category alongside the existing Gutenberg blocks / `[frak_*]` shortcodes / sidebar widgets.
  - `Frak_Elementor` orchestrator registers the category + widgets through the canonical `elementor/loaded` action so plugin boot order between Frak and Elementor doesn't matter — when Elementor isn't active the action never fires and the integration is a no-op (zero per-request cost).
  - `Frak_Elementor_Widget_Base` (extending `\Elementor\Widget_Base`) holds the shared category / help URL / settings whitelist / SWITCHER → bool helpers, plus a `register_style_controls()` helper that exposes a responsive **Style → Spacing → Margin** control mirroring the `spacing.margin` block support already enabled on the matching Gutenberg blocks.
  - Three concrete widgets (`Frak_Elementor_{Banner,Share_Button,Post_Purchase}_Widget`) declare the Elementor control schema mirroring each block's `block.json` and delegate rendering to the existing `Frak_Component_Renderer` so block / shortcode / sidebar widget / Elementor widget surfaces all emit byte-identical HTML.
  - Every text and textarea control is flagged `'dynamic' => array( 'active' => true )` so Elementor Pro users can wire ACF / Toolset / query parameters / other dynamic data sources into Frak attributes; zero cost when Pro is not active.
  - The renderer's public methods (`banner()`, `share_button()`, `post_purchase()`) gained an opt-in `bool $preview = false` parameter that prepends a bare `preview` HTML attribute on the web component when true — Elementor widgets pass it from `render()` whenever `Frak_Elementor::is_editor_context()` returns true (covers `?action=elementor`, `?elementor-preview=…`, and `action=elementor_ajax` admin-ajax widget renders) so the live preview iframe shows real referral copy without a backend handshake.
  - `<frak-banner>` and `<frak-post-purchase>` need an explicit `preview-mode` / `preview-variant` companion attribute alongside `preview` to know which preview state to paint — without it the web component waits for a runtime context that never arrives in the editor iframe and renders blank (only `<frak-button-share>` paints from `preview` alone). `Frak_Component_Renderer::wrap()` now consults a new `PREVIEW_DEFAULT_ATTRS` constant when `$preview = true` and auto-injects the same `referral` / `referrer` defaults the Gutenberg `editor.js` already emits, so every PHP-rendered preview surface (Elementor today, future REST / page-builder integrations tomorrow) renders the right variant out of the box. Caller-supplied `$preview_overrides` (a 4th opt-in param on `banner()` / `post_purchase()`) take precedence over the constant, which is what powers the new **Editor preview** sections in the Banner and Post-Purchase Elementor widgets: a `previewMode` SELECT (Referral success / In-app browser prompt) on Banner and a `previewVariant` SELECT (Referrer / Referee) on Post-Purchase — byte-for-byte parity with the Gutenberg blocks' *Editor preview* inspector panels. Settings are filtered out before the renderer call when not in editor mode so they never leak as unknown HTML attributes on the published frontend.
  - `Frak_Frontend::generate_config_script()` flips `waitForBackendConfig: false` in the same editor context so the preview-iframe SDK boots without waiting for the merchant dashboard, mirroring the trick `Frak_Blocks::generate_editor_config_script()` already uses for Gutenberg.
  - `Frak_Shortcodes::is_renderable_context()` now whitelists Elementor's editor REST / admin-ajax flows so the existing `[frak_*]` shortcodes also preview cleanly inside Elementor's HTML / Shortcode widget.
  - PHPStan stays green via a new `phpstan-elementor-stubs.php` referenced from `phpstan.neon` `scanFiles` — only the Elementor surface our integration touches is stubbed; production code never loads it (excluded from the `dist/*.zip` via `.distignore`).

### Changed

- `frak/post-purchase`: WooCommerce order context (`customer-id` / `order-id` / `token`) and the optional `products` gallery are now resolved in a single pass through `Frak_WooCommerce::get_post_purchase_data( $with_products, $cap )`, replacing the previous `get_order_context()` + `get_order_products()` pair. Both old methods independently called `resolve_current_order()` — meaning every post-purchase render performed two `is_wc_endpoint_url()` checks, two `wc_get_order()` lookups (one DB hit each on cache miss), and two URL-key / `view_order` capability checks. The new method resolves the `WC_Order` exactly once and returns `array{context, products}`, halving the per-render WC overhead on the thank-you / view-order endpoints. Public API: `get_order_context()` and `get_order_products()` are removed; the renderer is the only caller and was updated in the same change. Endpoint guards live in `resolve_current_order()` unchanged — same `key` URL match on `order-received` and same `view_order` meta-cap check on `view-order`.

- `frak/share-button`: dropped the **Share modal** option from the *Click action* dropdown. The SDK retired its modal-flow share path (`modalBuilder().sharing()`) in favour of the full-page `displaySharingPage` UI — that surface already supports product cards, error handling, and matches the post-purchase share flow, so maintaining a parallel modal path no longer paid for itself. Existing posts / merchant configs that still emit `clickAction="share-modal"` keep working: the SDK component falls through to `openSharingPage` at runtime so the share still opens, just on the full-page surface. Merchants who specifically want the embedded-wallet modal continue to pick **Embedded wallet**, which is unchanged.

- `frak/post-purchase`: when placed on a WooCommerce `order-received` / `view-order` endpoint, the rendered `<frak-post-purchase>` now auto-injects a `products` HTML attribute carrying the order's line items (title, `medium`-size featured image URL, product permalink) so the SDK's full-page sharing UI displays a card for each purchased item instead of a generic share screen. Items are extracted via a new `Frak_WooCommerce::get_order_products( $cap = 6 )` method (sharing the existing endpoint + capability guards via a `resolve_current_order()` private helper, refactored out of `get_order_context()`), JSON-encoded with `wp_json_encode( …, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE )`, and `esc_attr()`-escaped before emission. Capped at six items by default to keep attribute serialisation small; deleted-product line items and orders with zero resolvable products fall back to omitting the attribute entirely so the share still works without a product gallery. Variation products inherit the parent's image when no variation-specific media is set (standard WooCommerce behaviour). Side note: the share CTA on this card now routes through the full-page `displaySharingPage` SDK flow (which already supports product cards) instead of the modal-flow share path, which only renders Copy / Share buttons.

- `frak/post-purchase`: added a **Show purchased products** toggle to the *Behaviour* inspector panel (default on) so merchants can opt out of the auto-injected product cards without removing the block. New `showProducts: boolean` block attribute (default `true`); mirrored in `includes/blocks-manifest.php` (the source of truth on WP 6.7+). The renderer's new `Frak_Component_Renderer::should_show_products()` helper trims + lower-cases string inputs and treats `null` / empty string as "unset → default true" so older block instances saved before this attribute existed and shortcodes that pass `show_products=""` keep showing products. Falsy values matched are `false` boolean / `0` integer / `0|false|no|off` strings (whitespace-tolerant). The widget surface intentionally does not expose this toggle: WP's checkbox semantics make a default-true field awkward (an unchecked-yet-saved checkbox would silently disable the cards), and the renderer's default-on behaviour applies regardless.

- `frak/banner`: added a **Disabled** option to the *Editor preview → Preview mode* dropdown. Selecting it swaps the live `<frak-banner preview>` for an empty block wrapper — the block stays selectable via canvas hover and List View so the inspector remains reachable, but no preview UI clutters the canvas. Use case: a banner placed in a header/footer template part that would otherwise show its preview on every post in Gutenberg. Editor-only — frontend rendering and `Frak_Component_Renderer::banner()` output are unchanged.

- `frak/banner`, `frak/post-purchase`, `frak/share-button`: added Gutenberg `spacing.margin` support so merchants can adjust the block-level margin between Frak blocks and surrounding content from the right-sidebar **Styles** panel. Mirrored in `includes/blocks-manifest.php` (the source of truth on WP 6.7+). Color/typography/padding/border supports were intentionally **not** opted into: the SDK web components (`<frak-banner>`, `<frak-post-purchase>`, `<frak-button-share>`) ship hardcoded vanilla-extract styles whose class-level specificity overrides values inherited from the wrapper `<div>`, so enabling those controls would either no-op (color, fontSize) or paint a misleading frame around the already-styled component (background, padding, border). Revisit once the SDK exposes themable CSS custom properties on those components.

- `frak/banner`, `frak/post-purchase`, `frak/share-button`: routed Gutenberg's standard *Advanced → Additional CSS Class(es)* field into the inner web component instead of only the wrapper `<div>`. The merchant-supplied class is now joined onto the `<frak-banner classname="…">` / `<frak-post-purchase classname="…">` / `<frak-button-share classname="…">` HTML attribute, where the SDK forwards it onto the same DOM node that carries the stable BEM hooks (`.frak-banner__title`, `.frak-banner__cta`, `.frak-banner__description`, etc.). Merchant theme CSS targeting `.merchant-class .frak-banner__title { … }` now matches as expected — previously the class only landed on the outer wrapper, beyond the reach of those descendant selectors. Implementation: a new `Frak_Component_Renderer::merge_classnames()` helper merges `attributes.className` into `attributes.classname` at the top of every render method (block render, shortcode, widget) so all three insertion surfaces emit identical output. The custom *CSS class name* TextControl in each block's Advanced inspector panel was removed in favour of the WP-native field — existing posts that stored a value in the legacy `attributes.classname` keep rendering correctly because the renderer joins both. The block editor's live preview now mirrors the same merged value so what merchants see in Gutenberg matches the frontend output.

## [1.1.2] - 2026-04-28

### Added

- Auto-update via the standard WordPress "Plugins → Updates" UI without being listed on wordpress.org. The plugin now watches `frak-id/wallet` GitHub releases through [yahnis-elsts/plugin-update-checker](https://github.com/YahnisElsts/plugin-update-checker), filtering by the `wordpress-X.Y.Z` tag namespace and downloading the packaged `frak-integration-X.Y.Z.zip` release asset (with `vendor/` baked in) rather than GitHub's auto-generated source archive. PUC's check runs every 12 h on cron / admin page loads; merchants get the same one-click update flow as wordpress.org-hosted plugins.

## [1.1.1] - 2026-04-23

### Changed

- `frak/share-button`: default click action flipped from `embedded-wallet` to `sharing-page` so the out-of-the-box CTA lands on the hosted sharing page. The click-action override moved to the block's Advanced panel (and to the bottom of the widget form) — merchants rarely need to change it, so it no longer competes with the primary content controls.

- `frak/share-button`: added a `buttonStyle` preset (Primary / Secondary / None) that prepends WordPress core button classes (`wp-element-button`, `wp-block-button__link`, `is-style-outline`) onto the rendered `<button>`. Defaults to `primary` across block, widget, and shortcode surfaces so the share CTA picks up the merchant theme's `theme.json` button styling out of the box instead of rendering with the SDK's bare `.button` fallback. Merchants wanting the legacy look opt out with `buttonStyle => 'none'`.

- All three Gutenberg block editors (`frak/banner`, `frak/post-purchase`, `frak/share-button`) now return `null` from their `attr()` helper instead of `undefined` for empty values. WordPress 6.6/6.7 ships React 18.3, which silently **fails to call `removeAttribute()`** on custom elements when a prop transitions from a set value to `undefined` — the attribute stays stuck in the iframe DOM across re-renders. Passing `null` forces React to remove the attribute. This was corrupting the share button's editor preview: toggling "Show potential reward" off left `use-reward=""` on `<frak-button-share>`, which the web component then read back as a truthy string when computing `useReward`. The `use-reward` attribute itself was additionally switched to a conditional spread (`...( useReward ? { 'use-reward': '' } : {} )`) so the key is entirely absent from the props object when the toggle is off — React 18 can't forget to remove a key that was never set.

- Bridged the Gutenberg iframe canvas for Frak web components. Since WP 6.3, the block editor renders blocks inside a same-origin iframe and only forwards `<style>` / `<link>` tags — never `<script>` — so the `frak-sdk` script enqueued via `enqueue_block_editor_assets` defined custom elements in the outer admin window's `CustomElementRegistry` and never in the iframe's. Result: `<frak-button-share>`, `<frak-banner>`, `<frak-post-purchase>` rendered into the block canvas stayed as `HTMLUnknownElement` and never upgraded — the preview looked like an empty box. Added `includes/blocks/frak-editor-sdk-injector.js` which exposes `window.__frakEditorInjectSdk(hostElement)`; each block's `edit()` calls it from a `useEffect` after mount, walking up from a ref'd wrapper to `ownerDocument.defaultView`. If that window is the iframe (different from the outer window), the helper copies `FrakSetup.config` across the frame boundary and appends the SDK `<script>` to the iframe's `<head>`. Idempotent via a `__frakSdkInjected` flag so a page with three banner blocks doesn't stack three script tags. The SDK's own `loader.js` runs `discover(document.body)` + a MutationObserver in whichever window it loads into, so existing and future `<frak-*>` elements in that iframe upgrade automatically.

- Frontend SDK injection is no longer gated on `wp_is_block_theme()` — the plugin now works on classic themes too. The previous gate was a vestige of the floating wallet button (removed) and no longer serves a purpose: the SDK is enqueued via `wp_enqueue_scripts` with `strategy: defer`, which every well-behaved theme supports. Admin notice + documentation adjusted accordingly.

- Dropped unused `simplito/elliptic-php` dependency (~2.9 MB in the shipped zip).

- Cleaned up `window.FrakSetup` injection to match the current `@frak-labs/components` contract: only `config.metadata` (site name + logo) is emitted; `modalWalletConfig`, `modalConfig`, `modalShareConfig`, per-site modal i18n, and redundant `walletUrl` / `domain` defaults are gone.

- Added proper plugin headers: `Text Domain`, `Domain Path`, `Requires at least`, `Requires PHP`, `License`, `License URI`.

- Switched to WP 6.3+ script loading strategy (`strategy => 'defer'`) and injected inline config with `'before'` so `window.FrakSetup` is populated prior to SDK bootstrap.

- Bundled nine individual `frak_*` options into a single autoloaded `frak_settings` array (one-time migration on first load) to reduce `wp_options` footprint and collapse reads into a single in-memory lookup. `frak_webhook_secret` remains standalone (with autoload forced to `no`) because of its distinct credential semantics. The legacy `frak_webhook_logs` ring buffer option — autoloaded on v1 and no longer written to — is purged from `wp_options` during migration so upgrading installs don't leak dead autoload weight.

- Refactored `Frak_WooCommerce` to a stateless hook container (no instance held in memory between requests).

- Declared WooCommerce HPOS compatibility (`custom_order_tables`) via `before_woocommerce_init`.

- Replaced the hard-coded WooCommerce post-purchase injection with two independent surfaces: a new `frak/post-purchase` Gutenberg block for the UI, and a lightweight inline `trackPurchaseStatus` fallback for attribution. Both recognise the WooCommerce order-received (thank-you, URL-key guarded) and view-order (My Account, `view_order` capability guarded) endpoints, so `customer-id` / `order-id` / `token` are resolved server-side and auto-injected into the block. The inline tracker ALWAYS fires on these endpoints as a failsafe — `trackPurchaseStatus` is idempotent on the same `(customerId, orderId, token)` triple, so the block's web component and the inline fallback can both call it without double-counting. This keeps attribution working when the block is present but the SDK is still warming up, or when the merchant hasn't placed the block at all.

- Dropped jQuery from the admin bundle. `admin/js/admin.js` rewritten in vanilla JS using `fetch`, `URLSearchParams`, and modern DOM APIs.

- Floating wallet button removed entirely. All related settings (`enable_floating_button`, `show_reward`, `button_classname`, `floating_button_position`), admin UI, and `wp_footer` render path are gone. Users place buttons via the new `frak/share-button` Gutenberg block when they want one.

- Per-site modal i18n and language overrides removed from the plugin — these are now driven by the Frak merchant dashboard (`business.frak.id`), keeping the WordPress admin surface focused on what's WP-specific.

- WooCommerce purchase-tracking toggle (`enable_purchase_tracking`) removed. Tracking is now automatic whenever WooCommerce is active; the admin panel just explains when and how it fires.

- Replaced the ad-hoc `frak-integration.php` SPL autoloader with Composer's classmap autoloader. `composer.json` now maps both `includes/` and `admin/`; `build.sh` runs `composer install --optimize-autoloader` so production zips ship a warm classmap and no SPL closures fire per request.

- Settings page CSRF protection: form now emits `wp_nonce_field( Frak_Admin::SETTINGS_NONCE_ACTION )`, and `Frak_Admin::save_settings()` calls `check_admin_referer()` + a second `current_user_can( 'manage_options' )` check before persisting.

- Dropped `image/svg+xml` from the allowed logo upload types (avoids XSS via unsanitized SVG).

- Removed the unused `wp_enqueue_code_editor()` call from the admin settings-page enqueue path.

- Dropped the site-wide `wp_cache_flush()` from the settings save handler — we now only ping page-cache plugins (WP Rocket, W3TC, WP Super Cache) so persistent object caches (Redis, Memcached) are not invalidated on every save.

- Delegated order-status webhook delivery to WooCommerce's native webhook pipeline (`WC_Webhook` + `woocommerce_deliver_webhook_async`). The plugin now creates/updates a single `order.updated` webhook pointing at `https://backend.frak.id/ext/merchant/<id>/webhook/woocommerce`, signed with WC's own `X-WC-Webhook-Signature` (base64 HMAC-SHA256). The `Frak_Webhook_Helper` class, custom HMAC dispatcher, Action Scheduler worker, `frak_dispatch_webhook` action, `woocommerce_order_status_changed` handler, and the ephemeral `wp_cache` log ring buffer were all removed — WooCommerce now owns retry, delivery logging (visible under `WooCommerce → Status → Logs`), and admin visibility under `WooCommerce → Settings → Advanced → Webhooks`. `Frak_WC_Webhook_Registrar::ensure()` now takes a short-lived transient lock and falls back to a name/topic lookup so concurrent admin requests can't spawn duplicate webhook rows, and also watches `update_option_home`/`update_option_siteurl` so domain changes automatically re-point the delivery URL. The `upgrader_process_complete` hook also calls `ensure()` so v1.0 installs (which dispatched webhooks from PHP without ever creating a `WC_Webhook` row) are auto-migrated on plugin update — operators don't have to visit the settings page to keep attribution flowing. The settings page health probe now compares topic, API version, and secret against WooCommerce, surfaces `pending_delivery` and `failure_count`, and renders a "Merchant → Allowed Domains" hint when the domain drifts. `admin/js/admin.js` `postAjax()` is hardened against non-JSON responses (network error, 4xx/5xx, nonce `-1`, missing-action `0`) so button clicks surface a real error notice instead of silently stalling. The backend `/ext/merchant/:id/webhook/woocommerce` handler now acknowledges WooCommerce's unsigned initial `deliver_ping()` (form body `webhook_id=N`) with 200 so new webhooks never get stuck in `pending_delivery=1`, and maps orders carrying any `refunds[]` entries to `refunded` so partial refunds void attribution the same way full refunds do.

- Removed the dead `register_setting()` calls (settings are persisted via the custom nonce-protected handler; registrations were never exercised).

### Added

- New Gutenberg blocks, usable from the block editor on any theme type (classic or block / FSE):
  - `frak/share-button` wraps `<frak-button-share>` (rewards-aware share CTA).
  - `frak/banner` wraps `<frak-banner>` (referral success + in-app browser prompt).
  - `frak/post-purchase` wraps `<frak-post-purchase>` (thank-you card with referrer/referee variants).
    All three are dynamic (`render.php`), attribute-driven, and rely on the globally enqueued SDK — no per-block bundle download.
- `Frak_Blocks` registers every folder under `includes/blocks/` on `init` via a single glob loop, so adding a new block only requires dropping a new folder with `block.json` + `editor.js` + `render.php`.
- Three `[frak_*]` shortcodes (`[frak_banner]`, `[frak_share_button]`, `[frak_post_purchase]`) mirror the blocks for Classic Editor / TinyMCE, page builders (Elementor, Beaver, WPBakery), and theme/plugin authors calling `do_shortcode()` from PHP templates. Snake\_case attribute names map to the same camelCase block attributes; boolean toggles accept `"1" / "true" / "yes" / "on"`.
- Three sidebar widgets (`Frak_Banner_Widget`, `Frak_Share_Button_Widget`, `Frak_Post_Purchase_Widget`) for classic-theme sidebars / footers — also usable from the block-based widget screen via core's Legacy Widget block wrapper. Each widget exposes the same attributes as the matching block via a simple form UI.
- `Frak_Component_Renderer` centralises the block-attr → web-component-HTML mapping so the block `render.php`, the shortcodes, and the widgets all emit byte-identical markup and share the WooCommerce order-context auto-injection logic.

## [1.0.0] - 2026-04-16

### Added

- Initial release of the Frak WordPress plugin.

[Unreleased]: https://github.com/frak-id/wallet/compare/wordpress-1.3.0...HEAD

[1.3.0]: https://github.com/frak-id/wallet/compare/wordpress-1.2.3...wordpress-1.3.0

[1.2.3]: https://github.com/frak-id/wallet/compare/wordpress-1.2.2...wordpress-1.2.3

[1.2.2]: https://github.com/frak-id/wallet/compare/wordpress-1.2.1...wordpress-1.2.2

[1.2.1]: https://github.com/frak-id/wallet/compare/wordpress-1.2.0...wordpress-1.2.1

[1.2.0]: https://github.com/frak-id/wallet/compare/wordpress-1.1.11...wordpress-1.2.0

[1.1.11]: https://github.com/frak-id/wallet/compare/wordpress-1.1.10...wordpress-1.1.11

[1.1.10]: https://github.com/frak-id/wallet/compare/wordpress-1.1.9...wordpress-1.1.10

[1.1.9]: https://github.com/frak-id/wallet/compare/wordpress-1.1.8...wordpress-1.1.9

[1.1.8]: https://github.com/frak-id/wallet/compare/wordpress-1.1.7...wordpress-1.1.8

[1.1.7]: https://github.com/frak-id/wallet/compare/wordpress-1.1.6...wordpress-1.1.7

[1.1.6]: https://github.com/frak-id/wallet/compare/wordpress-1.1.5...wordpress-1.1.6

[1.1.5]: https://github.com/frak-id/wallet/compare/wordpress-1.1.4...wordpress-1.1.5

[1.1.4]: https://github.com/frak-id/wallet/compare/wordpress-1.1.3...wordpress-1.1.4

[1.1.3]: https://github.com/frak-id/wallet/compare/wordpress-1.1.2...wordpress-1.1.3

[1.1.2]: https://github.com/frak-id/wallet/compare/wordpress-1.1.1...wordpress-1.1.2

[1.1.1]: https://github.com/frak-id/wallet/compare/wordpress-1.0.0...wordpress-1.1.1

[1.0.0]: https://github.com/frak-id/wallet/releases/tag/wordpress-1.0.0
