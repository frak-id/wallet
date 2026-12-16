# SDK CDN pointer

## What ships in this PR

A stable, first-party URL — `https://sdk.frak.id/components.js` (prod) /
`https://sdk-dev.frak.id/components.js` (dev) — serving the shim
`sdk/components/cdn/components.js` builds, which pins one exact jsDelivr
version (`@frak-labs/components@<version>/cdn/loader.js`). It is an S3
object behind a CloudFront `sst.aws.Router`, with `Cache-Control: public,
max-age=300, stale-if-error=604800` — a release reaches merchants within
5 minutes plus one page load instead of jsDelivr's 7-day floating-tag TTL,
while the loader and chunks stay on jsDelivr as immutable exact-version
URLs, so no bandwidth moves.

Deliberately no `stale-while-revalidate`: it would let a browser run the
old version for one more page load after the 5 minutes, in exchange for
hiding a single `304` round trip that the deferred script mostly hides
behind HTML parsing anyway (and Safari ignores the directive). Every
browser therefore converges on the same schedule: next page load after
`max-age`. `stale-if-error` stays so an outage of the pointer keeps serving
the last known version for a week; a first visit during an outage takes
the `onerror` fallback instead.

The pointer is entirely Pulumi-managed. `infra/sdk-pointer.ts` generates the
object content from `sdk/components/package.json`, so `bun sst deploy --stage
sdk-pointer` (or `sdk-pointer-dev`) *is* the flip: a version change is a
diff on the object, and a `command.local.Command` keyed on the version runs
`aws cloudfront create-invalidation` for `/components.js` and waits for it
(`sst.aws.Router` declares an `invalidation` arg but does not implement it in
4.14.3, and SST's internal `DistributionInvalidation` provider cannot be
imported from user code: the config is bundled before `.sst/platform` is
extracted, so a fresh checkout fails to build). Deploying these stages
therefore needs the AWS CLI on the machine; GitHub runners ship it. The
stages are separate from `prod`/`dev` on purpose:
the release workflow and `deploy.yml` both run on `main`, and separate stages
mean separate state locks.

Every merchant-facing integration now points at the pointer instead of
jsDelivr's floating tag, as a **classic deferred script** (not `type=module`)
with an `onerror` fallback and asymmetric preconnects:

```html
<link rel="dns-prefetch" href="https://sdk.frak.id">
<link rel="preconnect" href="https://sdk.frak.id">
<link rel="dns-prefetch" href="https://cdn.jsdelivr.net">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<script
    src="https://sdk.frak.id/components.js"
    defer="defer"
    onerror="var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@frak-labs/components@latest/cdn/components.js';s.defer=true;document.head.appendChild(s)"
></script>
```

A script that fails to load never executes, so the fallback replaces the
pointer wholesale without double-evaluating anything. The `crossorigin`
asymmetry is deliberate: the pointer's own fetch is no-cors, so its preconnect must not carry `crossorigin`, while the
fallback's `import()` is a CORS-mode module fetch, so jsDelivr's must — the
browser only reuses a preconnected socket when the credentials mode matches.

Covered: `infra/config.ts` `componentsUrl` (flows into Shopify as
`FRAK_COMPONENTS_URL`), `apps/shopify`'s `listener.liquid` theme block and
`buildFrakSnippet.ts` copy-paste snippet (both derive the preconnect host and
the fallback tag from the resolved URL: `sdk-dev.frak.id` → `@beta`, else
`@latest`), `sdk/components`
README, `plugins/wordpress`, `plugins/prestashop`, and the deployed
`example/vanilla-js` demo (`vanilla.frak-labs.com`, stage `example`), which
loads `sdk-dev.frak.id` like a dev-stage merchant — the place to watch a
beta release propagate. `plugins/magento` is
excluded by policy (dead scaffolding, see `plugins/magento/AGENTS.md`).

## Deploy order

1. Merge. Nothing deploys yet — `deploy.yml` never touches the pointer
   stages, and the merchant-facing changes here only take effect once each
   surface is redeployed/republished (Shopify app deploy, plugin releases).
2. The next SDK release (`release.yml` on `main`, `beta-release.yml` on
   `dev`) publishes to npm, waits until jsDelivr serves
   `@<version>/cdn/loader.js` (`scripts/wait-for-jsdelivr.ts`), then runs
   `bun sst deploy --stage sdk-pointer[-dev]`. The first run creates the
   bucket, the distribution and the ACM certificate (a few minutes); later
   runs only rewrite the object and invalidate.
3. Verify: `curl -I https://sdk.frak.id/components.js` — expect `200`,
   `content-type: text/javascript; charset=utf-8`, the `Cache-Control`
   above, and the edge-injected headers (`access-control-allow-origin: *`,
   `cross-origin-resource-policy: cross-origin`, `timing-allow-origin: *`,
   `x-content-type-options: nosniff`).
4. Ship the merchant-facing changes: redeploy `apps/shopify` (the metafield
   sync in `ensureComponentsUrlMetafield` rewrites `frak.components_url` on
   the shop's next admin load once `FRAK_COMPONENTS_URL` changes) and cut
   new releases of `plugins/wordpress` / `plugins/prestashop`.

## Rollback / hotfix pin

```bash
SDK_POINTER_VERSION=1.2.1 bun sst deploy --stage sdk-pointer
```

Any published version works; `scripts/wait-for-jsdelivr.ts` honours the
same variable if you want the readiness check first. The bucket also keeps
object versions (`versioning: true`) as a last resort. Independently, every
integration's `onerror` fallback covers the pointer being unreachable at all
(CloudFront/S3 outage, DNS) by loading jsDelivr's floating tag instead.

The pin moves only `sdk.frak.id`. A page that loads jsDelivr's floating tag
itself follows npm's `latest` dist-tag instead, and so does the `onerror`
fallback. At least one live merchant loads the bare
`cdn.jsdelivr.net/npm/@frak-labs/components` (checked 2026-12-16). To roll
those pages back as well, move the tag (needs publish rights on the
package) and purge the two paths `release.yml` purges for it:

```bash
npm dist-tag add @frak-labs/components@1.7.1 latest
curl https://purge.jsdelivr.net/npm/@frak-labs/components
curl https://purge.jsdelivr.net/npm/@frak-labs/components@latest/cdn/components.js
```

jsDelivr serves the floating tag with `max-age=604800`, so a browser that
already holds the file can keep it for up to 7 days after the purge.

## Residual risks

- Verified before merge (2026-09-18): the `frak.id` hosted zone lives in
  Route53 in account `262732185023`, so the Router's `domain` can create the
  alias record and validate the ACM certificate on its own; and
  `github-action-deploy-role` carries `PowerUserAccess` with an OIDC trust
  on `repo:frak-id/*:*`, which covers the deploy from both release
  workflows.
- Deploying `sdk-pointer` from a branch points every merchant on the
  pointer at that branch's `package.json` version. It is published as long
  as the branch is `main` after a release; from anywhere else, run the
  readiness script first or set `SDK_POINTER_VERSION`.
- Once per visitor per 5-minute window, the components boot one round trip
  later (`If-None-Match` → `304` on the preconnected socket, ~30–100 ms);
  the loader chain behind it is several times that.
- The `onerror` fallback only fires on a *load* failure (network error,
  DNS, non-2xx on the script fetch); it cannot catch the pointer serving a
  200 with broken content, which is why `release.yml` verifies the exact
  jsDelivr URL before flipping rather than trusting the fallback for that case.

## Shopify ambassador page (`/shopify/ambassador`)

The same stack is the production origin of the Shopify app proxy page.
`infra/sdk-pointer.ts` uploads `apps/shopify/proxy/ambassador.liquid` as the
object `shopify/ambassador`, with `Content-Type: application/liquid`
(exactly what the app server's `liquid()` helper sends; the type that makes Shopify render the body inside the
shop's theme) and the same `Cache-Control` as the shim. One Liquid file
serves every shop: all shop state is read by Shopify from the shop
metafield, so nothing per shop lives on the CDN.

- **Rewrite**: a Router-level `viewerRequest` injection, which runs before
  SST's route matching, rewrites every URI starting with
  `/shopify/ambassador` to exactly `/shopify/ambassador` (Shopify forwards
  child paths and trailing slashes) and clears the query string. Shopify
  appends a unique `timestamp`/`signature` to every proxied request and the
  router's cache policy keys on all query strings, so without this every
  request would be a cache miss. Every other path, `components.js`
  included, is untouched.
- **Purge**: a second `command.local.Command` invalidates
  `/shopify/ambassador*`, keyed on a SHA-256 of the file, so a page change
  purges only the page and a version flip purges only `/components.js`.
- **CI**: `release.yml` deploys the stack on every publish run, which picks
  up the current file. On every other run on `main`, the `ambassador-page`
  job runs after the release job and deploys `sdk-pointer` with
  `SDK_POINTER_VERSION` set to the version `sdk.frak.id/components.js`
  serves at that moment (parsed from `sdk.frak.id/loader.js`, the re-export
  of that version's loader; the job fails if it cannot be parsed), so the
  SDK pointer never moves. It keys on the repo state, not on a per-push diff, so a run cancelled by a newer push cannot lose a
  page change; an unchanged file is a no-op deploy and its purge is keyed
  on the file hash.
- **Deploy order**: the stack first (`curl -I
  https://sdk.frak.id/shopify/ambassador` must return `200` and
  `content-type: application/liquid`), then
  `shopify app deploy` for the production app, whose `[app_proxy] url`
  points at it. The reverse order publishes a proxy URL that 403s.
- **Dev**: `sdk-dev.frak.id/shopify/ambassador` exists too, as a side effect
  of the shared code, but the dev Shopify app does not use it: its proxy
  points at the app server's `/proxy/ambassador` route (see the plan).

## Loader preload (`/loader.js`)

The shim is a deferred classic script, so its `import()` of `loader.js` only
starts once the page has finished parsing: the loader download sat after
`DOMContentLoaded` on every merchant page. Integrations cannot preload the
jsDelivr URL themselves because only the pointer knows the version.

`sdk[-dev].frak.id/loader.js` answers `200` with
`export * from "<the jsDelivr loader the shim imports>";`, generated by the
Router's viewer-request function with the same `Cache-Control` and edge
headers as the shim. Each integration emits
`<link rel="modulepreload" href="https://sdk.frak.id/loader.js">` next to its
script tag. The loader itself stays keyed by its jsDelivr URL, the one the
shim imports and the chunks import as `./loader.js`. Firefox follows the
wrapper's import and preloads the loader; Chromium does not follow a
modulepreload's imports, and WebKit ignores modulepreload.

The first release answered with a `302` to jsDelivr. On live jecosmetique.fr
(2026-11-25) Chromium and Firefox then downloaded the loader twice and the
listener started no earlier: the redirected preload is not reused by the
shim's `import()`. Pointing the shim at `/loader.js` instead is not an
option: the loader would be keyed by the pointer URL and evaluated a second
time under its jsDelivr URL by the chunks. With the wrapper, the same page
downloads and evaluates the loader once in all three engines.

The table below was measured before that check, against replayed HTML with
the pointer emulated, and does not reflect the live `302`. Chromium against
live merchant HTML replayed locally, 9 runs, medians, Slow 4G (150 ms RTT,
1.6 Mbps):

| Store | Placement | Listener iframe start | FCP | LCP |
|---|---|---|---|---|
| jecosmetique.fr (WordPress) | footer, next to the script | 9670 → 9027 ms | 3204 → 3196 | 8840 → 9004 |
| accalmie-lab.fr (WordPress) | footer, next to the script | 3209 → 3029 ms | 1268 → 1260 | 1292 → 1284 |
| harmo-skincare.fr (Shopify) | `<head>` (app embed) | 8127 → 7703 ms | 1788 → 1924 | 5620 → 5836 |

Unthrottled the gain is 10 to 20 ms. The LCP column is the real cost: the
loader's 35 KB now share the link with whatever the page is still fetching.
WordPress prints a second, `crossorigin` preconnect to the pointer because
the preload is CORS-mode and sits in the footer, far from the head hints
(not measured: the harness emulates latency per request, not per socket). Where the tag lands in `<head>`
(Shopify, PrestaShop) the 35 KB loader competes with the theme's own head
resources on a slow link, costing about 140 ms of FCP. `fetchpriority="low"`
made no difference. Firefox honours the preload but downloads the loader twice
if the shim runs while the preload is still in flight; WebKit ignores it.

Within 5 minutes of a release a browser can hold the old wrapper and the new
shim (or the reverse); the preload is then wasted for that one page load.
