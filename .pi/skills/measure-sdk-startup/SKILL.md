---
name: measure-sdk-startup
description: Measure Frak web SDK and listener startup on a deployed stage (prod or dev) from a synthetic merchant page in headless Chromium — time to iframe, listener connected, client ready, first RPC, share button, its reward amount and the sharing page, on cold, warm (new session) and next-page (same tab) visits, desktop and mobile-like CPU, with bytes per step and the cold critical path. Use to baseline startup before a performance change, to check what a released or dev-deployed change did, or to find where startup time goes; its compare script runs two or more unreleased SDK builds side by side on shaped fast and slow networks (fast, 4G, slow 4G), share click included. Read-only against the backend.
---

# Measure SDK startup

```bash
bun .pi/skills/measure-sdk-startup/scripts/run.ts --merchant <domain>
bun .pi/skills/measure-sdk-startup/scripts/run.ts --merchant vanilla.frak-labs.com --stage dev --runs 5
bun .pi/skills/measure-sdk-startup/scripts/report.ts <evidence dir>/results.jsonl
```

- `--merchant` is a domain registered on the stage and listed in its own `allowedDomains`; the script checks `/user/merchant/resolve` first and stops otherwise. Production has no Frak-owned merchant, so get the team's OK before loading a customer's domain (`nowanowater.com` was agreed for read-only loads on 2026-12-01).
- `--stage prod|dev` (default `prod`), `--runs N` (default 15; each run is a cold visit, then a warm and a nav visit, per condition), `--conditions desktop,mobile`, `--label NAME`, `--evidence DIR`, `--no-page-merchant-id` (see [How it is wired](#how-it-is-wired)).
- Needs `openssl` and Playwright's full Chromium from `apps/wallet` (`(cd apps/wallet && bunx playwright install chromium)`).
- Exit 0 when every visit passed, 1 when one failed, 2 on bad arguments or a stop (a 429 or a backend write).
- `--stage` origins come from `STAGE_ORIGINS` in `apps/shopify/scripts/stageArtifacts.ts`, the same table the theme block is generated from.

## What a visit measures

The page copies the Shopify theme block: head hints, `<sdk>/components.js`, `window.FrakSetup`, one `<frak-button-share>`. A visit loads it, waits for the client and one `getMerchantInformation` RPC, clicks the share button, and waits for `[data-testid="sharing-copy"]` in the listener frame.

- **cold**: a fresh profile. **warm**: the same profile relaunched seconds later (a new browser session), so the HTTP cache and localStorage stay, sessionStorage is gone, and the listener HTML is still inside its 5-minute cache. **nav**: the next page in the same tab right after the warm visit, so live connections, the memory cache and the listener's sessionStorage query cache all stay. Each run is cold, then warm and nav, per condition.
- **desktop**: site isolation on, no throttling. **mobile**: the iframe shares the page's process (`--disable-site-isolation-trials`) and the CPU runs 4x slower.
- Milestones, in ms from navigation start: `iframe.src` set, listener HTML first byte, listener connected (`iframeLifecycle: "connected"`), client ready (`frak:client`), first RPC answered, share button visible, share button shows the reward (its text gains a digit, so it needs a fixed reward on the merchant and the default `{REWARD}` text), and the click → sharing CTA delta. Also requests and KB per origin, TCP+TLS connect per host, the cold critical path, and gzip/transferred JS bytes for the first two desktop cold visits.

Not covered: the modal (see traps), Safari and Firefox, real phones and real mobile networks, a real merchant page's own weight, and return visits after the 5-minute HTML cache. For unreleased SDK builds and shaped networks, see [Compare builds on shaped networks](#compare-builds-on-shaped-networks).

## How it is wired

- The page is served from this machine at `https://<merchant>/produit`. `--host-resolver-rules` maps the merchant to a local Bun TLS server on port 8443 with a throwaway self-signed certificate, trusted by its key hash (`--ignore-certificate-errors-spki-list`). No request is intercepted, because a Playwright route sends every request through Node and skews the timings.
- The same rules resolve only the stage's SDK, wallet and backend hosts and jsDelivr. Every other host fails DNS, so the OpenPanel and PostHog hosts appear as `ERR_NAME_NOT_RESOLVED` under `failed requests`, as expected.
- The page carries the merchant id like Shopify's theme block (`metadata.merchantId` and sessionStorage `frak-merchant-id`), so estimated-rewards runs alongside `/user/merchant/resolve`. Pass `--no-page-merchant-id` (also on `compare.ts`) to measure WordPress, PrestaShop or hand-written integrations, which don't carry it: estimated-rewards then waits for `/resolve`.
- Each visit launches a persistent profile on the full `chromium` channel with background networking on. Without all three, Chromium ignores `<link rel=preconnect>`.
- An init script in every frame reports marks through an exposed binding, as epoch ms, so the page and the listener frame share one clock.

## Evidence

`<repo>/.pi/verify-evidence/<utc>-sdk-startup-<label>/` (gitignored) holds `results.jsonl`, one visit per line with every request's timing and sizes, and `summary.txt`, the report. `report.ts` re-summarizes a `results.jsonl`.

## Compare builds on shaped networks

```bash
bun .pi/skills/measure-sdk-startup/scripts/compare.ts --merchant vanilla.frak-labs.com \
  --arms dev=/tmp/ab/dev,branch=/tmp/ab/branch [--networks fast,fast4g,slow4g] [--conditions desktop,mobile] [--runs 6] [--no-page-merchant-id]
bun .pi/skills/measure-sdk-startup/scripts/compare-report.ts <evidence dir>/results.jsonl
```

- Each arm is a built `sdk/components/cdn` directory; the first arm is the baseline. `build:sdk` rewrites `cdn/` in place, so copy each build out before building the next. `name=real` is an arm that loads the stage's published SDK from the real SDK origin and jsDelivr.
- Each visit records the page's Resource Timing entries (navigation included) in `results.jsonl`, for a per-file critical path.
- Local arms are slightly fast in absolute terms: the shaper adds its RTT but not this machine's real latency to the SDK origin and jsDelivr. On the dev SDK served both ways, local was 75–200 ms ahead of `real` on the share button, the same for every local arm. Compare local arms with each other; quote `real` for absolute numbers.
- `--stage` defaults to `dev`: the arms change only the SDK, while the listener and backend are the stage's real ones. A listener change is measured after it deploys, or emulated by an init script in the listener frame.
- One cold visit per arm, network, condition and run, in rotating order. After the reward shows, `--click-delay` (default 1000 ms) waits, clicks the share button and times the sharing dialog in the listener frame; `--no-click` skips that. `summary.md` gives medians, quartiles, the change against the baseline and how many paired runs each arm won.
- The merchant page, `<sdk>/components.js` and `/loader.js` (as `infra/sdk-pointer.ts` serves them) and jsDelivr are served locally, Brotli-compressed, over HTTP/2. Every request goes through `scripts/shaper.ts`, a CONNECT proxy that shapes one shared link: bandwidth per direction, RTT, a TCP handshake per connection, and round-robin between connections. `fast` is unlimited plus 20 ms RTT, `fast4g` 9 Mbps / 60 ms, `slow4g` 1.6 Mbps / 150 ms.
- Why a proxy: Chrome's network throttling applies per renderer process, so on desktop it would leave the out-of-process listener iframe unthrottled and never make it compete with the page for bandwidth.
- HTTP/2 and Brotli matter. Over HTTP/1.1 each lazy chunk opens its own connection: on slow 4G the six chunks behind the share button took ~800 ms instead of ~190 ms, which hid the real effect in FRA-462's first runs.

## Known traps

- **The modal writes.** Opening it makes the listener `POST /user/identity/merge/initiate`, which creates an identity group on the merchant. Opening only the sharing page is what keeps the run read-only. A backend call that is not a GET is still detected as soon as it is sent: the visit stops waiting and no further visit starts, but that request has already reached the backend.
- **Rate limit.** `/user/merchant/*` answers 429 past 60 requests a minute per IP. A cold visit makes about four such calls; the script paces at 34 a minute and stops on a 429.
- **Preload.** A mounted share button makes the components ask the listener to warm the sharing page (`#preload=sharing`), so its code loads right after connect and the click only fetches a font.
- **First RPC and the reward** wait on the listener's `estimated-rewards` fetch, which starts only when the RPC reaches the listener, on the listener's own backend connection: the frame's network partition never reuses the page's sockets. On a nav visit it comes from the listener's sessionStorage cache instead. The harness's own `getMerchantInformation` shares the button's call (the SDK dedupes it), so it adds no request when the button text holds `{REWARD}`.
- **Self-signed certificates.** With `ignoreHTTPSErrors` alone, Chromium drops the first connection to each such origin and retries, preconnects included: about one extra handshake per origin (+335 ms on the merchant HTML on slow 4G, ~600 ms on the share button with local arms). `selfSignedCert().chromeArg` trusts the key instead; pass it to every launch.
- **Noise.** Run the same build twice before trusting a difference smaller than the quartile spread in `summary.txt`.
- **Analytics are blocked.** A real page also sends about twenty fire-and-forget analytics requests per visit; the timings leave them out.
- **Idle callbacks in the hidden listener.** On desktop the hidden cross-origin iframe runs in its own process and gets no idle periods once it has booted: a `requestIdleCallback` scheduled after boot never fires. Listener work that must run later belongs in a plain task.
