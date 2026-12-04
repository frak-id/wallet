# Rules

Uphill writes these rules from each metric's `description`. Write code that meets them. `uphill` scores each metric against its target, and `uphill --compare HEAD --compact` lists what a change made worse.

## Footprint

Gzipped bytes of every shipped surface, from fresh builds with STAGE=dev.

- Keep the eager JS of each entry small. Load chain code, routes and UI kits lazily. At most 20 kB.
- Link only the CSS the first screen paints from each entry. At most 4 kB.
- Keep what each listener flow adds over the boot small. Keep viem out of the modal. At most 20 kB.
- Keep each CDN script and each component chunk small. Merchants pay it on every page view. At most 3 kB.
- Keep each SDK export small for a consumer that imports only it. Do not pull the client or @noble/curves into helpers. At most 2 kB.
- Make each SDK entry bundle to nothing when unused. Keep top-level code free of side effects.
- Keep what Frak adds to a Shopify storefront and checkout small. Render extensions with Polaris web components, not extra libraries. At most 3 kB.

## Startup

The SDK and listener from a local build on a merchant page in headless Chromium, as `desktop` and as a `mobile` phone (4x CPU, 150 ms RTT, 1.6 Mbps, iframe in the page's process).

- Make the SDK client ready fast. Start the iframe early and keep the boot path short. At most 600 ms.
- Open each listener flow fast. Preload its code once ready. At most 300 ms.
- Do not block the merchant's main thread. Split listener work into tasks under 50 ms. At most 10 ms.
- Make few requests until a flow shows. Merge chunks and calls on the boot path.
- Keep the listener's JS heap small. Do not hold caches or libraries the flow does not use. At most 2 MB.

## Wallet

The wallet's production build, served as nginx serves it, loaded cold in headless Chromium as `desktop` and as a `mobile` Pixel 7 (4x CPU, 150 ms RTT, 1.6 Mbps), with the light suite's backend and RPC mocks. Pages: the standalone /sharing and /install the native SDKs open, and the SPA's /wallet logged out (it redirects to /register) and logged in. Mocked API calls skip the network throttle, so backend latency is not counted.

- Make each wallet page usable fast. Render its content from the first chunks, not after a chain of lazy imports. At most 700 ms.
- Paint each page's largest element early. At most 700 ms.
- Keep the main thread free while a page loads. Split hydration and store setup into tasks under 50 ms. At most 50 ms.
- Reserve space for what loads late. Do not shift the layout. At most 0.05.
- Make few requests before a page is usable. At most 6.
- Keep what each page downloads before it is usable small. Lazy-load what the first screen does not show. At most 40 kB.
- Keep each page's JS heap small. At most 1.5 MB.

## Business

The merchant dashboard's production build, loaded cold in headless Chromium on an unthrottled `desktop`, logged in through demo mode with every off-origin request blocked. Pages: /login, the stores dashboard and the campaign list. The router preloads each sidebar route as its link renders, so those count toward the first load.

- Make each dashboard page usable fast. Show its data from the first chunks, not after a chain of lazy imports. At most 50 ms.
- Paint each page's largest element early. At most 50 ms.
- Keep the main thread free while a page loads. Split work into tasks under 50 ms. At most 50 ms.
- Reserve space for what loads late. Do not shift the layout. At most 0.05.
- Make few requests before a page is usable. At most 10.
- Keep what each page downloads before it is usable small. Do not preload every sidebar route on first render. At most 150 kB.
- Keep each page's JS heap small. At most 4 MB.

## Correctness

Type errors, lint and tests across the workspaces.

- Fix every type error. Run `bun run typecheck` to check.
- Fix every biome diagnostic, warnings and infos included.
- Keep every test file passing. Run `bun run test`.

## Hygiene

Debt the gates hold flat but do not pay down.

- Keep comments within the AGENTS.md budget. Pay baselined findings down, then run `bun run lint:comments -- --update-baseline`.
- Delete the unused files, exports and types knip reports.
