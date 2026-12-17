---
name: verify-brands
description: Verify the Frak SDK and listener on every live brand store (the brands on frak.id/brands) by loading their real product pages in headless Chromium. Two branches. Before a release, run an unreleased SDK or listener build against the live one on every brand. After a release, check the published SDK on the live brands. Compares what each renders (components, reward, DOM, the sharing page after a share click) and prints how far a live page moves on its own, so a pixel diff can be judged. Read-only against production.
---

# Verify the Frak brands

```bash
# Before a release: a build against the live one (copy cdn/ out before the next build overwrites it)
mkdir -p /tmp/vb
STAGE=production NODE_ENV=production bun run build:sdk && cp -r sdk/components/cdn /tmp/vb/cdn
STAGE=production BACKEND_URL=https://backend.frak.id FRAK_WALLET_URL=https://wallet.frak.id \
  bun run --cwd apps/listener build && cp -r apps/listener/dist /tmp/vb/listener
bun .pi/skills/verify-brands/scripts/run.ts --arm live=real --arm new=/tmp/vb/cdn+/tmp/vb/listener --runs 3 --inject-share

# After a release: the published SDK on the live brands
bun .pi/skills/verify-brands/scripts/run.ts --arm live=real --inject-share
```

- `--arm name=real | <cdn dir>[+<listener dir>]`, repeatable, the first is the baseline. Either side may be `real`; an arm with only a cdn dir keeps the live listener.
- `--runs N` (default 1). Use 3 to compare arms: one arm's own run-to-run range is what tells a regression from a moving page.
- `--brands a,b` filters by slug or domain. `--product slug=<url>` sets the page of a brand whose discovery failed.
- `--inject-share` adds a `<frak-button-share>` where the page has none, so the share click still runs. Most brands have no button on the product page, so leave it on for a full run.
- `--label NAME` (default `check`).
- Exit 0 when every visit is ok or the page loads no Frak, 1 when a visit failed, 2 on bad arguments or a stop (a 429 from a Frak host).
- Build the listener for production as [measure-sdk-startup](../measure-sdk-startup/SKILL.md) says; the run refuses a listener built for another backend or missing a file it references. Playwright and Chromium come from `apps/wallet` (`(cd apps/wallet && bunx playwright install chromium)` if missing). The summary's pixel diffs call ImageMagick's `compare`.

## Covers / does not cover

Each visit is a fresh browser context on the brand's product page (the home page when none is found), desktop 1280x900, fr-FR. It passes when the page's Frak files came from the arm, no file the arm lacks was requested, a `<frak-button-share>` on the page (native or injected) rendered its inner button, and the share click opens the sharing page (`[data-testid="sharing-copy"]` in the listener frame).

Per visit it records the `frak-*` elements with their text, reward and DOM hash, an element screenshot each, the sharing-page screenshot, Frak console errors, and every request the guard blocked or aborted.

Reported, not failed: stores that load no Frak (today `emy.fizimed.com`, `accalmie-lab.fr`) and password-protected ones (`comblee.com`).

Not covered: the modal (it writes, see measure-sdk-startup), checkout, post-purchase and the thank-you card, a logged-in wallet, mobile, WebKit and Firefox, return visits, timing (measure-sdk-startup), and any page but the product page.

## How it is wired

- The brand list is parsed from `https://frak.id/brands` on every run, so it cannot go stale. Each brand's page is found per run: Shopify `/products.json` (first buyable product that is not a gift card), else the WooCommerce store API, else a product link on the home page, else the home page. What it found is in `discovery.json`.
- One Playwright route per context (`scripts/guard.ts`) decides every request. A Frak arm file is fulfilled from disk: the SDK through `sdk/components/scripts/cdnRoutes.ts` (`sdk.frak.id/components.js` and `loader.js`, jsDelivr `@frak-labs/components@*/cdn/*` and the bare package URL; the same table `try:merchant` uses), the listener through measure-sdk-startup's `listenerArm.ts` for `wallet.frak.id/listener/**`.
- A path an arm should serve but lacks answers 404 and fails the visit; an arm whose files were never requested fails it as "swap not proven". Nothing falls through to the live file.
- The first arm of each run rotates, so no arm always loads first.
- Read-only: any non-GET to a `*.frak.id` host is aborted, PostHog, OpenPanel and `e.frak.id` are blocked, non-GET cart, checkout and account requests to the merchant's own origin are aborted, `/user/merchant/*` is paced under 34 a minute for the whole run, and a 429 stops it. Only the Frak share button is clicked.

## Evidence

`<repo>/.pi/verify-evidence/<utc>-brands-<label>/` (gitignored):

```
summary.md      brands and pages found, per-brand table per arm, arm-against-arm table, errors, aborted writes
discovery.json  what discovery found per brand and how
results.jsonl   one visit per line
<brand>/<arm>/run<N>/
  visit.json    the visit as recorded, with every Frak request and each file served from the arm
  page.png  el-<tag>-<n>.png/.html  sharing.png (or after-click.png when the sharing page did not open)
```

The arm-against-arm table compares run 0 of each arm with the baseline. Each pixel count (ImageMagick AE) is followed by `[arm min–max, arm min–max]`, the smallest and largest difference between any two runs inside each arm. A cross-arm count inside those ranges is the page moving on its own, not the build.

## Known traps

- **Live pages move.** On oOlution the base-against-bump sharing page differed by 11270 AE: the merchant's own "Tournez la roue" popup, and one arm differed from itself by 10495. Read a pixel diff against the bracketed range; the share button element is the stable comparison.
- **Frak's Shopify theme block POSTs `_frak-client-id` to `/cart/update.js` on every page load** (`apps/shopify` `listener.liquid`). The guard aborts it, so every Shopify brand lists it under aborted merchant writes: expected, not a failure.
- **The stores are OK'd for read-only loads** (Rodolphe, 2026-12-17), the stores listed on frak.id/brands only. Ask before adding another.
- **Only the share click is allowed.** The modal posts `/user/identity/merge/initiate` to the real backend, and a served listener does not change that.
- **A second discovery inside a minute can meet a Shopify 429** on `/products.json` (it honours `Retry-After`, then falls back to the home page's product link). Space repeated runs.
- **Playwright through `apps/wallet` only**: `harness.ts` resolves it with `createRequire`; a bare import lets Bun install a second copy.
