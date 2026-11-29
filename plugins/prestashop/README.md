# Frak PrestaShop Module

> Integrates the Frak SDK with PrestaShop 8.1+: rewards-aware share buttons, post-purchase referral surfaces, and HMAC-signed order webhooks for purchase attribution.

| Surface           | Value                                              |
| ----------------- | -------------------------------------------------- |
| Module slug       | `frakintegration`                                  |
| Type              | `prestashop-module`                                |
| PrestaShop        | 8.1+                                               |
| PHP               | 8.1+ (CI runs 8.4)                                 |
| Distribution      | Admin uploader (zip, no merchant-side composer)    |
| License           | GPL-3.0-only                                       |
| Sister plugins    | [`plugins/wordpress`](../wordpress/) · [`plugins/magento`](../magento/) |

## Installation

1. Download `frakintegration-<version>.zip` from the [GitHub releases](https://github.com/frak-id/wallet/releases?q=prestashop) page.
2. In your PrestaShop back office, go to **Modules → Module Manager → Upload a module** and select the zip.
3. Once uploaded, click **Configure** to open the Frak Integration settings page.
4. Register the shop domain on your [Frak business dashboard](https://business.frak.id) under **Merchant → Allowed Domains** so the merchant resolver can map this shop to a Frak merchant UUID.
5. In the dashboard, open **Merchant → Purchase Tracker**, select **Custom** (there is no PrestaShop entry: the module posts to the custom webhook route), copy the secret and click **Register**. Paste the secret into the **Webhook Secret** field on the module config page, and click **Save Settings**.
6. Click **Refresh Merchant** if the badge does not flip to green automatically.

The module ships its `vendor/` directory inside the zip, so no composer install is required on the merchant side.

## Configuration

The Frak Integration page is reachable from **Modules → Module Manager → Frak → Configure** and exposes:

- **Brand**: shop name + logo URL (defaults to PS_SHOP_NAME + PS_LOGO). Surfaced to the SDK as `metadata.{name,logoUrl}`.
- **Webhook Secret**: the HMAC signing key copied from the Frak business dashboard. Outbound order webhooks are rejected by the backend without a matching secret.
- **Component Placements**: one checkbox per registered placement (share button on product / cart, banner at top / homepage, post-purchase on order confirmation / order detail). Lets merchants opt placements in or out without editing code or theme files.
- **Merchant**: read-only display of the resolved Frak merchant UUID + the shop's normalized domain.
- **Ambassador page**: *Create my ambassador page* publishes a CMS page holding `{frak_ambassador}`, titled "Become an ambassador" ("Devenir ambassadeur" in French), with the theme's page heading hidden because the component has its own. The panel links to the live page, or offers *Restore* when the created page is inactive. A CMS page you build with `{frak_ambassador}` counts as live too and keeps its theme heading. Disabling the module sets the created page inactive and enabling republishes it; uninstalling leaves it inactive under Design → Pages.
- **Maintenance → Refresh Merchant**: invalidates the cached resolver record and forces a fresh `GET /user/merchant/resolve` round-trip — use after a domain rename or after registering the shop on the dashboard for the first time.
- **Maintenance → Webhook queue**: pending / delivered / parked counts pulled from `FrakWebhookQueue::stats()`, the next-attempt timestamp for the oldest pending row, and the most recent error message. The companion **Drain queue now** button calls `FrakWebhookCron::run()` synchronously — useful before the cron URL is wired up, or to flush a backlog after fixing a backend outage.

The SDK pulls everything else (i18n strings, modal language, share-button copy) from the Frak business dashboard once the merchant is registered, so the module's configuration surface is intentionally minimal.

## Components

Four Frak web components are available: `<frak-button-share>`, `<frak-banner>`, `<frak-post-purchase>` and `<frak-ambassador>`. The first three can be auto-rendered on a configurable set of PrestaShop hooks (the **Component Placements** section in the admin). All four can be dropped into any `.tpl` file through Smarty function plugins, or typed into a CMS page as the same tags.

### Auto-render placements

| Component | Placement id | PrestaShop hook | Default | `placement` attr |
| --- | --- | --- | --- | --- |
| `<frak-button-share>` | `share_product` | `displayProductAdditionalInfo` | disabled | `product` |
| `<frak-banner>` | `banner_top` | `displayNavFullWidth` | disabled | `top` |
| `<frak-post-purchase>` | `post_purchase_confirmation` | `displayOrderConfirmation` | disabled | `order-confirmation` |
| `<frak-post-purchase>` | `post_purchase_detail` | `displayOrderDetail` | disabled | `view-order` |

Adding / removing a placement is a single edit in [`classes/FrakPlacementRegistry.php`](classes/FrakPlacementRegistry.php) plus a matching `hookXxx()` callback in [`frakintegration.php`](frakintegration.php) that delegates to `FrakDisplayDispatcher::dispatch()`.

### Per-placement options

Some auto-rendered placements expose a small set of merchant-tunable options on the configuration page (under the **Component Placements** section, next to each toggle). Available options today:

| Placement | Option | Type | Choices / format | Default |
| --- | --- | --- | --- | --- |
| `share_product` | Button style | select | `primary` / `secondary` / `none` | `secondary` |
| `banner_top` | Custom CSS class | text | letters, digits, spaces, dashes, underscores (max 200 chars) | (empty) |

Submitted values are validated by `FrakPlacementRegistry::setState()` (select choices restricted to the schema; text inputs trimmed, length-capped, and regex-validated) and persisted alongside the enable/disable flags in the same bundled `FRAK_PLACEMENTS` Configuration row — one autoloaded row, one decode per request. The dispatcher forwards every resolved option as a renderer attribute on `<frak-button-share>` / `<frak-banner>` / `<frak-post-purchase>`, so adding a new merchant-tunable option is a single schema entry on the placement (declare `type` / `label` / `default` and — for selects — `choices`).

### Smarty function plugins

Theme files can drop Frak components anywhere via four Smarty function plugins registered by the module:

```smarty
{frak_ambassador}
{frak_banner placement="hero" referral_title="Welcome back!"}
{frak_share_button text="Share & earn {REWARD}" no_reward_text="Share & earn" placement="sidebar"}
{frak_post_purchase variant="referrer" cta_text="Earn rewards"}
```

For a subscription campaign the SDK words `{REWARD}` itself: "up to 30 €" when the whole plan is capped, "from 10 €" when a share of each payment comes on top. Do not write "up to" before `{REWARD}`; if you do, the SDK keeps it or swaps it for "from" as needed. `reward_kind="subscription"` or `reward_kind="purchase"` on the banner, share button and post-purchase tags keeps the advertised reward to that kind of order; leave it out unless the store sells subscriptions.

Snake_case attribute keys are normalised to camelCase at the boundary so templates read naturally. The post-purchase variant emits the bare `<frak-post-purchase>` markup — order context (`customer-id` / `order-id` / `token`) is only auto-injected when the auto-render hooks (`displayOrderConfirmation`, `displayOrderDetail`) fire; pass the triple explicitly (`customer_id`, `order_id`, `token`) when calling the Smarty function on a non-order endpoint.

### Tags in CMS pages

The same four tags work when typed into a CMS page's content (Design → Pages), with attribute values in quotes:

```text
{frak_ambassador}
{frak_share_button text="Share & earn"}
```

CMS content is printed without Smarty, and PrestaShop's HTML cleaner strips raw `<frak-*>` elements on save, so the module swaps the text tags for their component at display time through the `filterCmsContent` hook. A tag alone in a paragraph replaces that paragraph. A tag that does not parse, or an unknown `{frak_…}` name, is left as typed. While the module is disabled the tags show as text.

### Post-purchase order-context resolution

On the auto-render order hooks, `<frak-post-purchase>` receives `customerId`, `orderId`, and `token` (`secure_key_orderId`) resolved by `FrakOrderResolver::getPostPurchaseData()` — no client-side data resolution needed. The same call pulls up to 6 line items (title / image URL / product link) and forwards them as a JSON-encoded `products` attribute so the SDK can paint product cards out of the box.

### Order status → Frak webhook

Two PrestaShop hooks feed the Frak webhook pipeline:

**`hookActionOrderStatusPostUpdate`** maps `OrderState` ids to Frak's webhook status:

| Trigger                                                                | Frak status |
| ---------------------------------------------------------------------- | ----------- |
| `PS_OS_WS_PAYMENT`, `PS_OS_PAYMENT`, `PS_OS_DELIVERED`, `PS_OS_OUTOFSTOCK_PAID` | `confirmed` |
| `PS_OS_CANCELED`, `PS_OS_ERROR`                                        | `cancelled` |
| `PS_OS_REFUND`                                                         | `refunded`  |
| `PS_OS_SHIPPING`, `PS_OS_PREPARATION`                                  | (skipped)   |
| any other state                                                        | `pending`   |

**`hookActionOrderSlipAdd`** fires on every credit slip (full or partial refund, shipping-only refund, standard return) and always emits `refunded`. Mirrors the WC backend's `refunds[]` rule and Magento's `sales_order_creditmemo_save_after` mapping — partial refunds void attribution because the backend's 4-status taxonomy (pending / confirmed / cancelled / refunded) does not differentiate full vs partial, and `refunded` and `cancelled` collapse into the same `cancelForRefund` flow that voids pending rewards and restores the campaign budget.

Each delivery is HMAC-SHA256 signed (base64-encoded raw digest, `x-hmac-sha256` header) against the `FRAK_WEBHOOK_SECRET` and POSTed to `https://backend.frak.id/ext/merchant/{merchantId}/webhook/custom`. The hook attempts a synchronous send with tight timeouts (5 s request / 3 s connect); any failure (network, non-2xx, timeout) lands in the `frak_webhook_queue` table and is retried by a cron drainer with exponential backoff (5 min → 24 h, 5 attempts) so order-status transitions never block the merchant for more than a few seconds. Delivery attempts are logged to **Advanced Parameters → Logs** with the `FrakIntegration` prefix.

### Retry cron

Failed webhook deliveries are persisted to a custom `{prefix}frak_webhook_queue` table and drained by a token-guarded front controller exposed at:

```
https://{shop}/index.php?fc=module&module=frakintegration&controller=cron&token={FRAK_CRON_TOKEN}
```

The exact URL is shown on the module configuration page. Wire it into a 5-minute cron — either via the official `ps_cronjobs` module or a server-level cron entry (`*/5 * * * * curl -fs '<URL>'`). The token is generated on install with `bin2hex(random_bytes(32))` and stored under `Configuration::FRAK_CRON_TOKEN`; comparison goes through `hash_equals` to be timing-safe. To rotate, delete the configuration row and reinstall the module.

## Development

```bash
composer install                             # Install runtime + dev dependencies
composer run cs                              # PSR-12 coding standard (phpcs)
composer run analyse                         # Static analysis (phpstan vs. real PrestaShop 8.2.6)
composer run test                            # Unit tests (phpunit)
./build.sh                                   # Package the module zip into dist/
```

PHPStan runs against a real PrestaShop checkout. The `composer analyse` script clones `PrestaShop/PrestaShop@8.2.6` into `.cache/prestashop-core/` on first invocation (and runs `composer install --no-dev` inside that clone) so the analyser sees the actual `Module` / `Configuration` / `Tools` / `Db` / `Order` / … API surface via `prestashop/php-dev-tools`. Subsequent runs are fast — the cache is reused. To roll forward, bump the tag in `composer.json#ps-core:fetch` and run `composer ps-core:update`.

The `test/docker-compose.yaml` file runs a local PrestaShop 8.2 shop on `localhost:8080` with this directory mounted as the module. `AGENTS.md` ("Local Test Site") has the procedure, the `FRAK_ENV` / `FRAK_MERCHANT_DOMAIN` dev switch that points the module at the Frak dev stack, and the smoke checklist.

## Release

The release flow lives in [`.github/workflows/release-php-plugins.yml`](../../.github/workflows/release-php-plugins.yml):

1. Dispatch the workflow with the new version (e.g. `1.0.1`) and tick `release_prestashop` (alongside any other plugins shipping in the same train). It opens a single `release/php-<version>` PR that bumps `composer.json#version` and promotes `[Unreleased]` to a dated section in `CHANGELOG.md` for every selected plugin.
2. Merge the PR (it carries one `release:<plugin>` label per selected plugin). The publish job runs the per-plugin tag + zip + GitHub release for each label present — for PrestaShop that means tagging `prestashop-<version>`, building the zip via `build.sh`, and uploading the artifact to a GitHub Release.

`composer.json#version` is the canonical source of truth for the module version. `build.sh` propagates the resolved version into `config.xml` and `frakintegration.php` inside the staged build directory only — the source tree carries the last-released values, and the released zip always reflects the resolved version.

## Support

For bugs, feature requests, or integration help, open an issue at [github.com/frak-id/wallet](https://github.com/frak-id/wallet/issues). Merchant-facing documentation is at [docs.frak.id](https://docs.frak.id).
