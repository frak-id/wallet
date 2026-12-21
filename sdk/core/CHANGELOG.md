# @frak-labs/core-sdk

## 1.10.0

### Minor Changes

- [#676](https://github.com/frak-id/wallet/pull/676) [`e8337cf`](https://github.com/frak-id/wallet/commit/e8337cf45662494e548b767508417abae862fa22) Thanks [@srod](https://github.com/srod)! - A merchant lookup that fails no longer replaces the merchant config the SDK already sent, and its placeholder config is no longer cached, so the next page load retries the lookup instead of trusting it. A lookup answering 404 drops the cached config for that domain, so a merchant the backend no longer knows is dropped by the next page load at the latest. A client that was destroyed while its merchant lookup was still running no longer restores the config afterwards. `sdkConfigStore.setConfig` accepts `{ persist: false }` to publish a config without caching it.

- [#541](https://github.com/frak-id/wallet/pull/541) [`f4a1332`](https://github.com/frak-id/wallet/commit/f4a133201c662cd089d98a0d737fddf1cf9b46e2) Thanks [@frak-atelier](https://github.com/apps/frak-atelier)! - Estimated rewards of a subscription campaign carry an optional `subscription` block: the rewards of each range of plan steps (`steps`, step 1 being the first payment), and what earns the steps after the first payment (`stepBy`: each paid cycle, each amount paid, or each period subscribed; absent means cycle). `selectBestReward` ranks such a campaign by its whole plan. Its `formatted` stays a bare amount or percentage, and the new `upTo` flag lets a surface word it; the plan itself comes back on `BestReward.subscription`. A plan mixing money with an uncapped share of the payment has no ceiling: its `formatted` is the money floor (fixed and capped steps), flagged `from` instead of `upTo`, and `isPlanReward(best)` tells a plan whether or not it has a figure. `rewardPrefixBefore` reads an "up to" / "from" a template already writes before a placeholder.
  
  The web components read a plan as "up to 30 €" / "jusqu’à 30 €", or "from 10 €" / "à partir de 10 €" for a floor, in the page language. A `{REWARD}` template already saying "up to", "from", "jusqu'à" or "à partir de" before the placeholder is not doubled, and its wording is swapped when it contradicts the figure. `<frak-post-purchase>` now picks and words its reward like `<frak-button-share>`, and the ambassador page, the wallet badge and the post-purchase card have plan wording of their own.
  
  `selectDisplayCampaign` and `selectBestReward` take an optional `rewardKind` (`"subscription"` or `"purchase"`, exported as `RewardKind`) so a page advertises what its order can earn. `"purchase"` never selects a subscription campaign; `"subscription"` prefers one and falls back to the purchase campaigns a subscription checkout also earns (those not excluding subscription orders); unset keeps the best of every campaign. `<frak-button-share>`, `<frak-button-wallet>`, `<frak-banner>`, `<frak-post-purchase>` and `<frak-ambassador>` take it as the `reward-kind` attribute, a placement's `rewardKind` wins over it, and the sharing page opened by the component receives it too. `parseRewardKind` is exported from `@frak-labs/core-sdk/rewards` to narrow an untrusted value to a `RewardKind`, `getInstallUrl` takes a `rewardKind` (an unknown value is dropped), and the `displayModal` and `displaySharingPage` RPC metadata carry an optional `rewardKind`.
  
  `getInstallUrl` also takes a `targetInteraction`, carried as `interaction` on the install link, and `parseInteractionTypeKey` is exported from `@frak-labs/core-sdk/rewards` to narrow an untrusted value. `InteractionTypeKey` gains the keys a campaign can already carry and the type did not list: `referral_signup`, `game_join` and a bare `custom`. `<frak-post-purchase>` opens its sharing page and builds its claim link for the `purchase` interaction, so both advertise the reward of the card. The reward text of a component now follows a change of `reward-kind`, placement or products after first render, and the install links of `<frak-post-purchase>` and `<frak-ambassador>` are rebuilt with it.

### Patch Changes

- [#657](https://github.com/frak-id/wallet/pull/657) [`e22bf07`](https://github.com/frak-id/wallet/commit/e22bf07c7d60f32a7b05b002b78ff278d6344412) Thanks [@srod](https://github.com/srod)! - On a page that names its merchant, the SDK now picks up the merchant lookup and the reward estimate that the `components.js` script has already started, instead of sending them again. The share button shows its reward sooner, and each cold visit still makes one request of each kind.

## 1.9.1

### Patch Changes

- [#652](https://github.com/frak-id/wallet/pull/652) [`5729264`](https://github.com/frak-id/wallet/commit/572926448ca192ac88b458fdc0a29b8b8ac4cc9c) Thanks [@srod](https://github.com/srod)! - The SDK sends no analytics from a page on a reserved `.invalid` host. Automated npm scanners run every release in a sandbox that imitates a browser on such a host, and their runs were reaching Frak's product analytics as fake page views.

## 1.9.0

### Minor Changes

- [#641](https://github.com/frak-id/wallet/pull/641) [`082d5bc`](https://github.com/frak-id/wallet/commit/082d5bc2e4a7c092c266376e565ce0503a94bd7e) Thanks [@srod](https://github.com/srod)! - `@frak-labs/core-sdk/rewards` exports two promotion helpers, so every surface shows the same day and title. `formatPromotionEnd(endsAt, locale)` names the promotion's last day in Paris time, reading `endsAt` as exclusive, so a midnight end shows the day before. `isChristmasPromotion(code)` tells whether a promotion gets the Christmas title.

- [#635](https://github.com/frak-id/wallet/pull/635) [`9b0730f`](https://github.com/frak-id/wallet/commit/9b0730fb6f54f45073d927903ac495b29c268b45) Thanks [@srod](https://github.com/srod)! - Reward amounts keep their cents: an 8.50 € reward now shows as "8,50 €" instead of "9 €", and `formatAmount` pads "8,5 €" to "8,50 €" and "$12.3" to "$12.30". Whole amounts are unchanged ("23 €"). `formatAmountParts` returns a new `whole` field on `RewardAmountParts`, `true` when the cents round to zero (where `formatAmount` drops them).

- [#620](https://github.com/frak-id/wallet/pull/620) [`a48c7ea`](https://github.com/frak-id/wallet/commit/a48c7eaf4acd8f63f701a601bae64fd5e4be7c46) Thanks [@KONFeature](https://github.com/KONFeature)! - Rewards can now carry a Frak promotion. When Frak runs a promotional period on a brand (for example `CHRISTMAS_26`, 2× from December 10 to 24), `MerchantReward.referrer` and `referee` already hold the boosted rewards, and the new optional `MerchantReward.promotion` gives the period's `code`, `multiplier`, `recipients` and dates, with the brand's own reward of each boosted side in `promotion.regular`. `selectBestReward` passes the promotion through on `BestReward.promotion` and adds `regularFormatted`, the same reward formatted without the boost, so a surface can show both; both are set only when the requested audience's side is boosted. A reward without a promotion is unchanged.

## 1.8.1

### Patch Changes

- [#610](https://github.com/frak-id/wallet/pull/610) [`f120f61`](https://github.com/frak-id/wallet/commit/f120f618b0fe855b6c26e41b60d4de766064ca87) Thanks [@srod](https://github.com/srod)! - The anonymous id's key is now created, signed with and hashed by the browser's WebCrypto, so the pure-JS crypto library is no longer in your bundle: each action that carries the id is about 15 kB gz lighter (`getClientId` 19.7 → 4.6 kB, `createIFrameFrakClient` 27.2 → 12.0 kB), and the components `loader.js` drops from 37 to 22 kB. The library still loads on its own, as a separate file, where WebCrypto is missing (pages served over plain HTTP), and once for a key stored before the SDK kept its public half. Ids and proofs are unchanged, and a key stored by an earlier version keeps its id.

- [#612](https://github.com/frak-id/wallet/pull/612) [`abc0cd7`](https://github.com/frak-id/wallet/commit/abc0cd7468abb466eda6865cddf150c92172377a) Thanks [@srod](https://github.com/srod)! - Production builds with webpack, Next or Vite now work with the npm packages. Their `exports` maps no longer publish the `development` and `production` conditions, which sent those bundlers to TypeScript source they could not resolve (`Can't resolve './config'`, `Failed to resolve entry for package "@frak-labs/frame-connector"`). The code entries now resolve to `dist/`, as they already did with esbuild; core-sdk's test fixtures stay JSON files under `src/`.

- [#599](https://github.com/frak-id/wallet/pull/599) [`0c7175d`](https://github.com/frak-id/wallet/commit/0c7175dd398d35da3e7cfe2385605025f8dcc349) Thanks [@srod](https://github.com/srod)! - When a page sets `metadata.merchantId` to a UUID and nothing else identifies the merchant yet, `setupClient` starts the rewards request with it instead of waiting for the merchant lookup, so the share button can show its reward sooner on the first visit. Components still show the rewards of the merchant the lookup returns.

- [#598](https://github.com/frak-id/wallet/pull/598) [`bf2ddb0`](https://github.com/frak-id/wallet/commit/bf2ddb0200495db2747d7e7f6071283630b2da47) Thanks [@srod](https://github.com/srod)! - Importing the SDK without using it now leaves nothing in the bundle, even when the bundler ignores `sideEffects`. The `TextEncoder` and the React contexts are marked pure, and the default environment is read when needed instead of at module load.
- Updated dependencies [[`abc0cd7`](https://github.com/frak-id/wallet/commit/abc0cd7468abb466eda6865cddf150c92172377a)]:
  - @frak-labs/frame-connector@1.8.1

## 1.8.0

### Minor Changes

- [#582](https://github.com/frak-id/wallet/pull/582) [`c8d0224`](https://github.com/frak-id/wallet/commit/c8d0224ea2171818eca17a1d5894c67bd484cb0a) Thanks [@srod](https://github.com/srod)! - Reward amounts show as soon as the SDK is set up. New `getMerchantRewards()` reads the merchant's rewards from the backend without the wallet iframe (5 min cache, memory and `localStorage`, so a new session within that window makes no request), `setupClient` starts it early, `getMerchantInformation()` is built on it, and the share button, banner and ambassador page no longer wait for the client. They wait only for setup, which `sdkConfigStore.isScoped` now reports; `setupClient` publishes the environment before it. The page hands what it fetched to the listener through a new `merchant-rewards` lifecycle event.
  
  `getMerchantInformation()` (and so `useGetMerchantInformation()`) can now reject with a plain `Error` when the rewards request fails, not only with a `FrakRpcError`; the hook's error type is now `FrakRpcError | Error`.

- [#581](https://github.com/frak-id/wallet/pull/581) [`5556326`](https://github.com/frak-id/wallet/commit/5556326dd3aeb2dd30d4e32cd0b5ad00db7eaabb) Thanks [@KONFeature](https://github.com/KONFeature)! - The SDK now sends its analytics events to Frak's PostHog project instead of OpenPanel, through a small built-in client (no `posthog-js`, no `@openpanel/web` dependency, no cookie). Events stay anonymous: they are keyed on the SDK client id, never tied to a person profile on the merchant page, and carry `sdk_version`, `merchant_id`, `domain` and, once connected, the user's `wallet`. The merchant page keeps one analytics session in `sessionStorage`, shared with the wallet iframe through a `sessionId` parameter on the listener URL and `sdkSessionId` on `resolved-config`. No exception or page view is collected on the merchant page.
  
  `FrakClient.openPanel` is replaced by `FrakClient.analytics` (`SdkAnalytics`: `capture`, `register`, `flush`, `distinctId`, `sessionId`); on the CDN build, `window.FrakSetup.client.openPanel` is gone the same way. `trackEvent(client, event, properties)` is called as before with a `FrakClient` and now reads `client.analytics`: its first parameter is typed `Pick<FrakClient, "analytics">`, so a hand-built `{ openPanel }` object no longer type-checks. `createSdkOpenPanel` and `createPostHogMirror` are removed; `getSdkAnalytics()` returns the page's analytics client. `destroy()` releases it, and the last client destroyed on a page flushes and detaches it.
  
  Every URL an event carries (page URL, referrer, or any URL inside a property) keeps only its `utm_*` query parameters: every other parameter, the fragment and any credentials are dropped before sending. `createPostHogClient` and `getStoredId` are exported for Frak's own apps; they are not part of the documented API and may change in any release.
  
  `minor` on `core-sdk` despite the removals: `openPanel` exposed a third-party client so the SDK could send its own events, and nothing outside Frak's packages had a reason to call it; the documented actions and components are unchanged, and `trackEvent` keeps its call shape. An integrator who did read `client.openPanel` should switch to `client.analytics`.

## 1.7.4

### Patch Changes

- [#552](https://github.com/frak-id/wallet/pull/552) [`ea0b2ae`](https://github.com/frak-id/wallet/commit/ea0b2aef8fd3d3100aff2e0ac366bfd1851f154d) Thanks [@srod](https://github.com/srod)! - `setupClient` starts the merchant config fetch before the wallet iframe loads, so a cold or stale-cache start no longer waits for the iframe `load` event.

- [#554](https://github.com/frak-id/wallet/pull/554) [`e723622`](https://github.com/frak-id/wallet/commit/e7236223cb7069341294001d0b1371faff60c79d) Thanks [@srod](https://github.com/srod)! - Return visits no longer re-derive the anonymous identity's public key before creating the wallet iframe: it is stored next to the private key and reused for that exact key.

- [#551](https://github.com/frak-id/wallet/pull/551) [`dd4f038`](https://github.com/frak-id/wallet/commit/dd4f038b408d1d1c9270c4bd38a988a53950b51f) Thanks [@srod](https://github.com/srod)! - `setupClient` no longer waits for the merchant config fetch when a cached config was already sent to the wallet iframe. The fresh config is still applied and sent when it arrives.

- [#555](https://github.com/frak-id/wallet/pull/555) [`bec13f0`](https://github.com/frak-id/wallet/commit/bec13f080a7e762d71b996c881662e3d7432121e) Thanks [@srod](https://github.com/srod)! - `createIframe` preconnects the wallet and backend before deriving the client id, and the wallet hint no longer carries `crossorigin`, which put it in a socket pool the iframe navigation never uses.

## 1.7.3

### Patch Changes

- [#522](https://github.com/frak-id/wallet/pull/522) [`8ddbc4c`](https://github.com/frak-id/wallet/commit/8ddbc4cbd5ca373dc780265cda768f9b9839644f) Thanks [@srod](https://github.com/srod)! - Production builds of the SDK now also send a copy of every OpenPanel `track` event to Frak's PostHog project, for a trial next to OpenPanel. It uses a plain `fetch` to `e.frak.id` (no `posthog-js`), drops wallet addresses and transaction hashes, sets no cookie, keeps nothing in storage and ties no event to a person profile. A failed request is ignored and never affects the page or OpenPanel.

## 1.7.2

### Patch Changes

- [#478](https://github.com/frak-id/wallet/pull/478) [`857e09b`](https://github.com/frak-id/wallet/commit/857e09b3f0272d8c8dae4cf8aa1b202ad1f5132e) Thanks [@srod](https://github.com/srod)! - Export the `ReferralState` type from `@frak-labs/core-sdk/actions` and `@frak-labs/core-sdk/bundle`. It is the resolved value of `referralInteraction()`, and `useReferralInteraction()` in `@frak-labs/react-sdk` now names it in its return type.

## 1.7.1

### Patch Changes

- [#474](https://github.com/frak-id/wallet/pull/474) [`1c9dca4`](https://github.com/frak-id/wallet/commit/1c9dca4aa6467069b71d567cb28070dfd592dec3) Thanks [@KONFeature](https://github.com/KONFeature)! - A second `setupClient` call now detaches the client bound to the `#frak-wallet` iframe it replaces, at once. Before, that client kept its listeners and its proof refresh timer until its next refresh, and its in-flight requests stayed pending until then.

- [#474](https://github.com/frak-id/wallet/pull/474) [`6735782`](https://github.com/frak-id/wallet/commit/673578255a68148fdf0a9c798625965097f7861e) Thanks [@KONFeature](https://github.com/KONFeature)! - `createRpcClient` now handles only the messages sent by its `emittingTransport` window. Before, it accepted any window on the target origin, so two clients on one page each acted on the other's iframe lifecycle events, and a `redirect` with `openInNewTab` could open two tabs. A client whose iframe has left the DOM now detaches itself on its next visibility change, or within 5 minutes, instead of on another iframe's message.

- [#474](https://github.com/frak-id/wallet/pull/474) [`09e05be`](https://github.com/frak-id/wallet/commit/09e05bedbab77ea473d92861851e97943fbb45a2) Thanks [@KONFeature](https://github.com/KONFeature)! - The CDN bootstrap now reports `sdk_init_failed` when `initFrakSdk` fails, for example when `window.FrakSetup.config` is missing. The event was never sent before, because it went through a client that does not exist after a failed init. It is now sent once per failed attempt, with `reason`, `config_missing` and the page `domain`. `trackEvent` accepts any object that carries an `openPanel`.
- Updated dependencies [[`6735782`](https://github.com/frak-id/wallet/commit/673578255a68148fdf0a9c798625965097f7861e)]:
  - @frak-labs/frame-connector@1.7.1

## 1.7.0

### Minor Changes

- [#448](https://github.com/frak-id/wallet/pull/448) [`e1ce4a0`](https://github.com/frak-id/wallet/commit/e1ce4a0b1756e4544a420d900781b0a6de2d7e30) Thanks [@srod](https://github.com/srod)! - `FrakIFrameClientProvider` now creates a fresh client when it mounts again, instead of reusing the previous one bound to a removed iframe, and detaches its client when it unmounts. `client.destroy()` accepts `{ detachOnly: true }` to stop a client's listeners and timers while keeping its iframe and the cached merchant config. A client whose iframe has left the DOM detaches itself on the next lifecycle message instead of acting on it.

### Patch Changes

- [#449](https://github.com/frak-id/wallet/pull/449) [`0cb4743`](https://github.com/frak-id/wallet/commit/0cb4743932f92b82cb20db6f43d7f05984eac95e) Thanks [@srod](https://github.com/srod)! - SDK requests no longer wait forever for a wallet iframe that never connects: after 30 seconds they fail with `clientNotConnected`, `waitForConnection` resolves `false`, and `setupClient` detaches the client and returns `undefined` instead of hanging. A response that an `onResponse` middleware cannot process now rejects its request instead of leaving it pending, and closes a `listen()` stream instead of skipping that chunk. `listen()` takes an optional `onError` callback that receives the failure when a stream cannot be sent, the wallet answers with an error, or a response middleware throws. `watchWalletStatus` with a callback now rejects in that case instead of hanging. `cleanup()`, which `client.destroy()` runs, now rejects requests still in flight and reports open streams to `onError` with `clientNotConnected`, and a request made after it fails without being sent, so a provider remount no longer leaves `useWalletStatus` pending forever.
- Updated dependencies [[`0cb4743`](https://github.com/frak-id/wallet/commit/0cb4743932f92b82cb20db6f43d7f05984eac95e)]:
  - @frak-labs/frame-connector@1.7.0

## 1.6.0

### Minor Changes

- [#398](https://github.com/frak-id/wallet/pull/398) [`82c3e61`](https://github.com/frak-id/wallet/commit/82c3e611d25603799c02a35297eaae6c7d4c19e3) Thanks [@KONFeature](https://github.com/KONFeature)! - A visitor with unclaimed rewards and no Frak wallet is now reminded on the merchant site, with the amount, a countdown and a link to the wallet install page.
  
  `@frak-labs/core-sdk` adds the `getRewardSummary` action and the `RewardSummary` / `PendingRewardSummary` types. It reads what this browser's anonymous identity earned at the merchant (pending rewards, deadline, whether a wallet is linked) with a signed request, returns `null` on any failure, and gives up after 5 seconds.
  
  `@frak-labs/components` builds the reminder on it:
  
  - `<frak-reward-reminder>` is a floating pill (bottom-left by default, snoozed for the browser session once dismissed) that expands into a card. The CDN loader mounts it by itself when something is waiting. It is on by default; `rewardReminder.enabled: false` in the SDK config or the dashboard turns it off, and `rewardReminder.position` picks the side. Its card text can be overridden with the `heading`, `description` and `cta` attributes.
  - `<frak-banner>` gains a `pending` mode (`pendingTitle`, `pendingDescription`, `pendingCta`) that replaces the pill while it is on screen.
  - `<frak-ambassador>` shows a "Your rewards" section: a claim prompt above the hero for an unlinked visitor, a recap of what was received and what is on its way for a linked one.
  - `<frak-post-purchase>` offers a Claim button next to Share to a referee whose wallet is not linked.
  
  The summary is cached per browser and refetched after a referral, and after the visitor comes back from a claim link.

## 1.5.5

### Patch Changes

- [#371](https://github.com/frak-id/wallet/pull/371) [`23b299b`](https://github.com/frak-id/wallet/commit/23b299b7c37fd9c39e5ba25307cf79145c491e62) Thanks [@srod](https://github.com/srod)! - `<frak-ambassador>` takes its accent colour from the merchant's dashboard setting (`components.ambassador.accentColor`, `#rrggbb`). It outranks the colour sampled from the host theme; a `--frak-amb-accent` the merchant sets in CSS still outranks it. Button text stays white while it reads at 3:1 on the accent and turns black below that, and a light accent on a light page no longer colours the reward figures. Without the setting, nothing changes.

- [#381](https://github.com/frak-id/wallet/pull/381) [`3be24e0`](https://github.com/frak-id/wallet/commit/3be24e0e050d8cb6190b36d308c23bb60dc73afc) Thanks [@srod](https://github.com/srod)! - French amounts of 1 000 € or more now show a visible thousands gap. `formatAmount` and `formatAmountParts` (and the reward strings built on them) separate fr-FR thousands with U+00A0 (no-break space) instead of ICU's U+202F (narrow no-break space), which Inter and similar fonts draw too thin to see. The amount still never wraps. Code that matches these strings exactly must expect U+00A0.

## 1.5.4

### Patch Changes

- [#358](https://github.com/frak-id/wallet/pull/358) [`0990bfc`](https://github.com/frak-id/wallet/commit/0990bfc8e36389445a51472d12947f24f3f0ffcb) Thanks [@KONFeature](https://github.com/KONFeature)! - Leaving Instagram's in-app browser on iOS works again. Instagram silently drops `x-safari-https://` since its version 417, so `redirectToExternalBrowser` now uses Instagram's own `instagram://extbrowser/` scheme there (Instagram asks the user to confirm, then opens the default browser). It only works from a user tap. Facebook and Android are unchanged. New export: `isInstagramBrowser`.

- [#358](https://github.com/frak-id/wallet/pull/358) [`02bc412`](https://github.com/frak-id/wallet/commit/02bc41295e5cd1d873d15ec91f669911e7090266) Thanks [@KONFeature](https://github.com/KONFeature)! - Pages where the browser blocks storage (for example Firefox with all cookies blocked) no longer report a false `sdk_iframe_handshake_failed` with reason `asset_push`: blocked storage now simply means there is no backup to restore. When a CSS, i18n or backup push to the wallet really fails, the event now names the `asset` and carries the `error_name` and `error_message`.

- [#358](https://github.com/frak-id/wallet/pull/358) [`d9d53c9`](https://github.com/frak-id/wallet/commit/d9d53c9a588a16068463f5369d89875e7530f007) Thanks [@KONFeature](https://github.com/KONFeature)! - An empty product `utmContent` no longer hides the caller's `utmContent`: `mergeAttribution` now treats it as absent and uses `perCall.utmContent`. `FrakContextManager.update` now returns `null` for a URL that is not `http:` or `https:` (for example `myapp://…` or `ftp://…`) instead of adding `fCtx` to it, so a share link never opens another app. `FrakContextManager.replaceUrl` is unaffected and still rewrites a `capacitor://` or `file://` page. New `@frak-labs/core-sdk/context/sharing-links-fixtures` export: the share-link and `fCtx` corpus the native SDKs assert against.

## 1.5.3

### Patch Changes

- [#339](https://github.com/frak-id/wallet/pull/339) [`5acdddd`](https://github.com/frak-id/wallet/commit/5acddddadfd836d3bf77c0a5070f0e79471149f6) Thanks [@KONFeature](https://github.com/KONFeature)! - `sdk_iframe_handshake_failed` with `reason: "timeout"` now says why: whether the wallet listener ever answered (`listener_seen`), the error that stopped it booting (`listener_error`), the page state over the wait (`visibility_state`, `was_hidden`, `online`) and how long the iframe took to load (`iframe_load_ms`). A connection that lands after the timeout is still reported, as `sdk_iframe_connected` with `after_timeout: true`.

## 1.5.2

### Patch Changes

- [#336](https://github.com/frak-id/wallet/pull/336) [`4724991`](https://github.com/frak-id/wallet/commit/472499121b34a5e5717c344305dfddefa13664ce) Thanks [@srod](https://github.com/srod)! - Published through npm trusted publishing, with a provenance attestation.
- Updated dependencies [[`4724991`](https://github.com/frak-id/wallet/commit/472499121b34a5e5717c344305dfddefa13664ce)]:
  - @frak-labs/frame-connector@1.5.2

## 1.5.1

### Patch Changes

- [#329](https://github.com/frak-id/wallet/pull/329) [`b270162`](https://github.com/frak-id/wallet/commit/b2701622966a3e76540b37c87da70a208cfed23a) Thanks [@KONFeature](https://github.com/KONFeature)! - `setupClient` reads the visitor's cached merchant config before it creates the wallet iframe, instead of once the iframe has loaded. On a return visit, `<frak-ambassador>` paints the merchant's dashboard text and photo straight away rather than swapping them in over the built-in copy, and the banner and buttons no longer wait for the iframe before they appear (they stay disabled until the client connects).

- [#329](https://github.com/frak-id/wallet/pull/329) [`ce9ef54`](https://github.com/frak-id/wallet/commit/ce9ef54b6629f14d2c8a72afc97225b600f68d00) Thanks [@KONFeature](https://github.com/KONFeature)! - `getInstallUrl` returns a shorter link: the `/i` path, 22-character ids instead of 36-character UUIDs, and no `a=` when a proof is attached, since the wallet reads the anonymous id from the proof. A typical credentialed link drops from about 295 to 236 characters, which makes for a sparser QR code. Treat the returned URL as opaque.
  
  `@frak-labs/core-sdk/identity` also exports the codec behind those ids: `compactUuid` turns a UUID into its 22-character form, and `expandCompactUuid` turns it back.

## 1.5.0

### Minor Changes

- [#321](https://github.com/frak-id/wallet/pull/321) [`2020de0`](https://github.com/frak-id/wallet/commit/2020de05c5e4b5548f17c41df121b1febb45cfe4) Thanks [@srod](https://github.com/srod)! - Add `<frak-ambassador>`, a full-page referral landing a merchant places on a page they own, and `getInstallUrl`, the attributed wallet install link it hands off to.
  
  `<frak-ambassador>` renders in Light DOM, full width, with no wallet session required: a hero, the referral reward, a three-step explainer, a two-sided "your friends win too" region, a referral block with one Share button, the official App Store and Google Play badges in the page's language (with a QR code of the same install link on screens from 768px), and an FAQ. Everything that promises the friend a benefit (the two-sided region, the hero pill, and one FAQ answer) renders only when the campaign rewards the friend; otherwise that answer switches to perk-free wording. Copy ships in English and French and follows the merchant's language. Every string and image can be overridden by attribute, except the perk-free version of that FAQ answer. The hero photo, headline and intro, reward wording, button labels and FAQ also read the merchant's settings from the Frak business dashboard, below attributes and above the built-in copy; without a chosen photo the hero uses the merchant's Explorer main image. Either kind of override that uses `{REWARD}` gives way to the default wording while no fixed amount resolves. Every visitor sees the same page; only the campaign's rewards change what it says. When no fixed reward resolves, the page falls back to reward-free wording instead of hiding. The share buttons open the wallet sharing page, and both store badges link to the wallet `/install` page. The CDN loader fetches the component as its own chunk (about 28 kB gzipped) only on pages that place it, and the QR encoder as a further chunk (about 6 kB) only on wide screens; on npm it is `@frak-labs/components/ambassador`.
  
  Theming: the twenty-two `--frak-amb-*` custom properties are the supported surface, and the `frak-ambassador__*` classes are best-effort. On mount the component reads the host page's primary button, headings and card radius, and fills only the properties the merchant did not set. When the page offers no reliable signal it writes nothing and the shipped defaults show; a page dedicated to the program rarely has a brand button to read, so merchants should set `--frak-amb-accent` themselves. A sampled button colour too light to read as text still fills the buttons, while the reward figures take the page's text colour. The store badges keep their official colours against host stylesheet resets.
  
  `getInstallUrl({ merchantId?, checkoutToken? })`, in `@frak-labs/core-sdk/actions`, returns `<wallet>/install?m=<merchantId>&a=<anonymous id>#p=<frak-install-v1 proof>`. The proof rides in the fragment, so it never reaches a server log. `a=` is kept when no proof can be signed, because the Play Store referrer is built from it alone. A `checkoutToken` rides in the query for post-purchase pages, where the install-code mint accepts it without a proof. Without a `merchantId` it uses the one the SDK config resolves, as `trackPurchaseStatus` does, and returns `undefined` when none resolves.

- [#323](https://github.com/frak-id/wallet/pull/323) [`3577d7f`](https://github.com/frak-id/wallet/commit/3577d7f5ca6218cfcfcd67a3195556cc40c4d608) Thanks [@KONFeature](https://github.com/KONFeature)! - The sharing page now reports which component opened it, and `<frak-ambassador>` reports an impression.
  
  `displaySharingPage` accepts an optional `metadata.entryPoint` (`"share_button" | "post_purchase" | "ambassador" | "auto_open"`), exported as `SharingPageEntryPoint`. It is analytics only: the listener reports it as `entry_point` on `sharing_page_opened` and `sharing_page_viewed`. The share and wallet buttons, the post-purchase card, the ambassador page and the `?frakAction=share` auto-open each set their own value. A direct `displaySharingPage` call that omits it reports none.
  
  `<frak-ambassador>` emits `ambassador_impression` once per mount, after the client is ready and the backend config has resolved. A merchant that turns out to be `hidden` is never counted.

## 1.4.2

### Patch Changes

- [#312](https://github.com/frak-id/wallet/pull/312) [`ddb7798`](https://github.com/frak-id/wallet/commit/ddb7798108c006bd7d5d655ab519b3f918c0c3b8) Thanks [@KONFeature](https://github.com/KONFeature)! - Render the listener overlay in the top layer so merchant widgets stop covering it.

  The iframe sat at `z-index: 2000001` as a plain child of `<body>`. Merchant pages routinely pin a widget at 2147483647 — Smile.io's launcher and most cookie banners do — and 2147483647 is the ceiling, so no z-index could clear them. Raising ours to the same value does not help either: at equal z-index the later DOM node wins, and those widgets are injected on `window.load`, after the SDK has already appended the iframe.

  `changeIframeVisibility` now promotes the iframe with `popover="manual"` while it is shown and drops the attribute when it is hidden. The top layer sits outside the z-index order, so the overlay covers every widget regardless of what the merchant stacks. The attribute is removed on hide because `[popover]` while closed resolves to `display: none`, and the hidden iframe has to stay live to serve RPC. Promotion does not move the element in the DOM, so the iframe is not reloaded and the listener session survives.

  The UA stylesheet dresses a popover as a box — `background-color: Canvas`, `border: solid`, `padding: .25em` — so the shown branch now pins all three inline. The background is the load-bearing one: the listener page is transparent and the merchant page shows through the full-screen overlay, which an opaque iframe would blank out.

  Browsers without the Popover API (Safari below 17) keep the previous z-index-only behaviour.

- [#312](https://github.com/frak-id/wallet/pull/312) [`db0cca3`](https://github.com/frak-id/wallet/commit/db0cca3545d45518f3721416148f64ebc3f840e8) Thanks [@KONFeature](https://github.com/KONFeature)! - Sign identity proofs on Safari, where a PKCS#8 key carrying no public point cannot be imported.

  `signProof` picked its signer from `@noble/curves`' `isSupported()`, which probes keygen and JWK export and never touches the secret-key import every signature actually goes through. WebKit passes that probe, so WebCrypto was selected, and then every real call failed: noble's `raw` secret-key format wraps the 32-byte scalar in a PKCS#8 that omits the optional `[1] publicKey`, and `CryptoKeyEC::platformImportPkcs8` hands the result to an X9.63 importer wanting `04||X||Y||D`. WebKit cannot derive the point from the scalar, so it reads it out of the blob — walking onto the `[1]` tag without testing that it is there. The import threw, `signProof`'s catch returned `null`, and nothing surfaced. Gecko rejects the same encoding.

  Because `buildSdkIdentity` drops all three proofs together when each one is null, `resolved-config` reached the listener with no `sdkIdentity` at all on every WebKit browser, including all of iOS. Without a `frak-install-v1` proof the sharing confirmation could not build an `/install` link and rendered its "Get my N euros" CTA disabled, which is how this was found. The `merge` and `mergeSource` proofs were lost on the same path, so SSO and in-app-redirect identity merges were silently skipped there too.

  Keys are now encoded as a complete PKCS#8 carrying the public point, which WebKit accepts, so Safari keeps the native signing path rather than falling back to software. Two guards sit under it: the probe signs once with the encoding production uses instead of trusting `isSupported()`, and a signature that fails after the probe passed demotes to the pure-JS signer for the rest of the page instead of dropping the proof.

## 1.4.1

### Patch Changes

- [#308](https://github.com/frak-id/wallet/pull/308) [`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63) Thanks [@KONFeature](https://github.com/KONFeature)! - Key OpenPanel on the SDK's anonymous id, and stop auto-tracking partner pages.

  SDK events now carry `__deviceId` set to the persistent anonymous client id, overriding OpenPanel's own device derivation (project + IP + user agent, rotated daily). The listener, the SSO popup and the standalone `/sharing` + `/install` pages resolve the same id, so a funnel can span the partner page, the iframe and the wallet instead of depending on an IP and user agent staying identical for under a day. As a side effect the wallet origin no longer collapses every merchant's visitors into one anonymous profile.

  `trackScreenViews` and `trackOutgoingLinks` are now off. Both collected the merchant's own traffic rather than referral signal: `sdk_initialized` already fires once per page load, and `banner_impression` / `post_purchase_impression` are the correct denominators for CTA funnels. `trackAttributes` stays off — `data-track` would let partner markup choose event names and ship arbitrary `data-*` values.

  Note that SDK events no longer carry a populated `__path`: the web SDK only sets it from a screen view. Merchant attribution is unaffected (`merchant_id` and `domain` are global properties), and component events still carry `placement`.

- [#308](https://github.com/frak-id/wallet/pull/308) [`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63) Thanks [@KONFeature](https://github.com/KONFeature)! - Close the two gaps in sharing entry-point coverage.

  `share_button_impression` is new, and fires from both `<frak-button-share>` and `<frak-button-wallet>`. Both tags already reported `share_button_clicked`, so instrumenting only one of them would have produced a click-through rate above 100%. Payload matches `share_button_clicked` (`placement`, `target_interaction`, `has_reward`) so the two divide cleanly, and it fires once per mount — `reward` is deliberately outside the effect's dependencies, since its async arrival would otherwise bill a second impression for one render.

  `sharing_page_auto_opened` is new and covers `?frakAction=share`, which opened the sharing page while emitting nothing at all. A `sharing_page_opened` originating from an emailed link was indistinguishable from one caused by a click. It carries `placement`, `has_link` and `has_products`, and fires ahead of the open so the sequence reads the same way a click does.

  Every sharing entry point now reports exactly one trigger event, so their relative volumes are directly comparable.

## 1.4.0

### Minor Changes

- [#294](https://github.com/frak-id/wallet/pull/294) [`2d6912c`](https://github.com/frak-id/wallet/commit/2d6912ce8fbca937ed058ce957870bc77a6e8f98) Thanks [@srod](https://github.com/srod)! - Keep sku-only products in the sharing payload, and stop a malformed share URL from unmounting the listener.

  `SharingPageProduct.title` becomes optional, and `sanitizeSharingProducts` keeps an entry that carries only scope fields. A `<frak-button-share products='[{"sku":"SHOE-42"}]'>` previously lost its product context entirely — `normalizeSharingProduct` dropped any entry without a title — while the byte-identical attribute on `<frak-banner>`, which goes through `sanitizeProductDetailsList`, kept it. Since every share CTA now routes `products` to the sharing page, that drop also cost the scope on sharing-page reward ranking. A title is a display concern; a sku is a matching one, so the two no longer travel together: the full array reaches reward selection while only titled entries draw a product card.

  `FrakContextManager.parse` and `update` now return `null`, and `remove` returns its input unchanged, when handed a URL the platform cannot parse. `update`'s doc comment already promised null-on-failure and did not deliver: `new URL("shop.example.com")` throws `TypeError: Invalid URL`, and `<frak-post-purchase>` derives its share base from a bare host, so the throw landed in a render-phase `useMemo` inside a listener tree that has no ErrorBoundary — blanking the whole Frak iframe on the primary post-purchase CTA rather than just the overlay. `<frak-post-purchase>` also normalises a bare host to `https://` before sharing, and degrades to no link when the value cannot be salvaged.

  `minor` on `core-sdk`: `title` moving from required to optional is source-compatible for a caller _writing_ a product, but a consumer _reading_ `product.title` as a non-optional `string` now gets `string | undefined` and must handle it — a type-level break for anyone who did that, so it is not a patch. `patch` on `components`: no exported signature changes, only the link resolution behind `<frak-post-purchase>`.

- [#294](https://github.com/frak-id/wallet/pull/294) [`ee02d5b`](https://github.com/frak-id/wallet/commit/ee02d5bdb51e3eb141e290aa5114acb3a5e9c0d1) Thanks [@srod](https://github.com/srod)! - Remove the embedded wallet and the modal's sharing step. Every share surface now goes through the sharing page.

  The drawer the listener rendered over the partner site is gone, along with the RPC method that opened it:

  - `displayEmbeddedWallet()` is removed from `@frak-labs/core-sdk/actions`.
  - `frak_displayEmbeddedWallet` is removed from `IFrameRpcSchema`; the listener no longer registers a handler for it.
  - The `DisplayEmbeddedWalletParamsType`, `DisplayEmbeddedWalletResultType`, `LoggedInEmbeddedView`, `LoggedOutEmbeddedView`, `EmbeddedViewActionSharing` and `EmbeddedViewActionReferred` types are removed.

  Nothing has to change on the merchant side:

  - `<frak-button-wallet>` keeps working. It opens the sharing page now, so the tag, its attributes and its Magento/legacy integrations are untouched. One observable addition: the tag now reports `share_button_clicked` on every tap (it previously emitted nothing), with `click_action: "sharing-page"` always — since this button never carried a legacy config, it cannot show up in a legacy-config query, but any dashboard counting `share_button_clicked` volume now includes wallet-button taps alongside `<frak-button-share>`'s, with no field telling the two tags apart. `has_reward` on this event is best-effort: it reads an asynchronously fetched reward, so a tap landing before that resolves reports `false` even when a reward exists.
  - `<frak-button-share click-action="embedded-wallet">` keeps working and lands on the sharing page, exactly like the retired `"share-modal"` value already did. `clickAction` no longer selects a surface — every click opens the sharing page — so it stays typed to accept any string and the resolved value is still reported on the `share_button_clicked` event, which is how you find merchants still on a legacy config. With the embedded wallet gone the setting has no alternative left to select, so the WordPress and PrestaShop plugins stop emitting it entirely.
  - `window.FrakSetup.modalWalletConfig` is deprecated and narrowed to `{ metadata?: { position?: "left" | "right" } }`. Only the button position is still read, so integrations that inject it (Magento) keep their configured anchor.

  Stored merchant configs are left alone: the backend still accepts and emits `clickAction: "embedded-wallet"` and `components.buttonWallet`, both of which now resolve to the sharing page.

  The legacy modal's sharing step is removed with it. It was the last caller of a surface `displaySharingPage` already replaced — `<frak-button-share>` stopped using the modal flow in `@frak-labs/components` 1.0.3 — and production shows no partner traffic reaching it.

  This part is a breaking change, hence the major:

  - `modalBuilder().sharing()` is removed. Use `displaySharingPage()` for a share flow, or `modalBuilder().reward()` when you only need the success screen.
  - `FinalActionType` no longer has its `sharing` variant; a `final` step takes `{ key: "reward" }`. Passing `{ key: "sharing" }` to `displayModal()` is now a type error rather than a silently dead path.

  The modal's login, SIWE and transaction steps are unchanged, as are `sendTransaction()` and `siweAuthenticate()`, which build their own steps and never touched the final one.

  A partner bundle cached before this release can still send `{ key: "sharing" }` over RPC. The listener coerces any non-reward final action to the reward screen on the way in, so such a call renders the reward screen rather than pairing sharing copy with a dismiss button.

  `@frak-labs/nexus-sdk` takes a patch: its Gapianne integration drops an unreachable wallet-button helper and a stale i18n override.

- [#294](https://github.com/frak-id/wallet/pull/294) [`2b5f2cc`](https://github.com/frak-id/wallet/commit/2b5f2cc5892267400e13fd039887332891675455) Thanks [@srod](https://github.com/srod)! - Replace `config.walletUrl` with `config.env`, which states both the wallet and backend origins instead of guessing the backend from the wallet URL by substring-matching known hosts.

  ```ts
  // before
  { walletUrl: "https://wallet-dev.frak.id" }

  // after
  { env: "dev" }

  // local, or any host the presets don't know
  { env: { wallet: "https://localhost:3000", backend: "https://localhost:3030" } }
  ```

  `env` defaults to `"prod"`, so integrations that never set `walletUrl` need no change. Anything that did must move to `env`.

  `env` is page-level, not scoped to a single client or provider: the last integration to set one wins, and doing so logs a warning. Omitting `env` leaves the published value as is.

  An unknown stage name, or an object missing either origin, is reported with `console.error` and falls back to production rather than failing silently. Trailing slashes are stripped.

  New exports: the `FrakEnvironment` type, plus `setEnvironment` / `getEnvironment`.

- [#294](https://github.com/frak-id/wallet/pull/294) [`c42f254`](https://github.com/frak-id/wallet/commit/c42f2540e42e5c776e04f83ccdcb19b1c389887f) Thanks [@srod](https://github.com/srod)! - Carry the order's checkout token through `displaySharingPage`, so `<frak-post-purchase>` reaches the same identity fallback the Shopify checkout extension already used.

  `DisplaySharingPageParamsType` gains an optional `checkoutToken`, `openSharingPage` forwards it, and `<frak-post-purchase>` sends the `token` it already holds for purchase tracking. The listener's sharing page then resolves the anonymous id from the order when the SDK holds none, and builds its install link from the token instead of returning nothing — a cleared or ad-blocked `localStorage` previously left that CTA dead.

  Only a _proven_ id travels: an `anonymousId` without its `frak-install-v1` proof is refused by `install-code/generate`, so the token is preferred over it rather than the reverse, and the two are never sent together.

  Scope worth knowing: this fixes the install CTA for that buyer, not the share link. When the order resolves to a server-minted (`frakmint_`) id, the FrakContext v2 codec — which encodes UUIDs only — cannot carry it, so the share link stays empty. Such an id is now discarded at the client boundary rather than passed on to die inside the encoder.

  The token is a bearer credential: `GET /user/identity/order-client` is unauthenticated, and `install_codes.checkout_token` is stored as plain text and is not single-use. This change widens the set of platforms that put it in a URL — from Shopify's checkout token to WooCommerce and PrestaShop, both of which build theirs from the order key (`<order_key>_<id>` and `<secure_key>_<id>`). On WooCommerce that same key already gates order lookup by URL, so the value is reused rather than newly exposed. Same exposure class as the existing Shopify surface, more surfaces.

### Patch Changes

- [#294](https://github.com/frak-id/wallet/pull/294) [`ce242a0`](https://github.com/frak-id/wallet/commit/ce242a0a094230bc23fcfa377793b2b924ac913e) Thanks [@srod](https://github.com/srod)! - Run the legacy-id migration and the identity keygen once per origin, rather than once per copy of the SDK on the page.

  A page routinely holds more than one copy — the CDN `components` bundle beside an npm `@frak-labs/core-sdk` import — and each has its own module state while sharing one `localStorage`. The guards were module-level, so a first load carrying a legacy id sent one `/merge/initiate` + `/merge/execute` pair per copy, and a first visit could generate two keys: the losing copy then signed proofs with the winner's stored key, covering an anonymous id it never reported.

  Both now claim a `navigator.locks` lock. Where the API is absent (any non-secure context) behaviour is unchanged.

## 1.3.0

### Minor Changes

- [#287](https://github.com/frak-id/wallet/pull/287) [`47c25a0`](https://github.com/frak-id/wallet/commit/47c25a069fa524e692b0eec6fe71265cd92b01d1) Thanks [@KONFeature](https://github.com/KONFeature)! - Every anonymous client id is now derived from a P-256 keypair and provable. The random, unprovable fallback id is gone.

  **BREAKING** — three public signatures changed, because derivation is inherently async:

  - `getClientId()` now returns `string | undefined` instead of `string`. It stays synchronous (it is exposed at runtime on `window.FrakSetup.core`, and consumers such as the Shopify cart-attribute snippet call it inside a sync function), but it returns `undefined` until derivation completes rather than minting an id on the spot. On a cold read it schedules derivation in the background so a later call succeeds.
  - `createIFrameFrakClient()` now returns `Promise<FrakClient>`.
  - `processReferral()` is now `async` and returns `Promise<ReferralState>`.

  New `getClientIdAsync(): Promise<string>` awaits derivation, joining any in-flight work. **Prefer it everywhere an `await` is possible** — it is the only accessor that is correct on a cold cache. It needs no `setupClient` call. It rejects rather than resolving an unprovable id.

  Also exported: `buildListenerUrl()`, so both iframe creators share one URL builder.

  Other fixes:

  - `FrakIFrameClientProvider` (React) never passed `clientId` to the listener iframe, so the listener silently fell back to its own persisted store instead of the SDK-seeded identity. It now seeds the URL via `buildListenerUrl`.
  - `createIFrameFrakClient` resolves the anonymous id once, after the merchant-config fetch is already in flight, so derivation overlaps the network call rather than delaying it.
  - The Shopify snippets listened for a `frakClientReady` event that was renamed to `frak:client` in `6e9006605`; both now listen for the current name.

  Migration: replace `getClientId()` with `await getClientIdAsync()` wherever you can await. If you must stay synchronous, handle `undefined` — note that on a first-ever visit both `getClientId()` and `localStorage.getItem('frak-client-id')` are now empty until derivation finishes.

- [#287](https://github.com/frak-id/wallet/pull/287) [`a8cd523`](https://github.com/frak-id/wallet/commit/a8cd5239d5ccb5dd81568ff036bb40bbd4ef6f1a) Thanks [@KONFeature](https://github.com/KONFeature)! - Add `prepareSsoUrl()` to open the SSO popup without hitting popup blockers.

  `openSso()` has to resolve the client and merchant ids and sign a proof before it can build the URL, so `window.open()` no longer runs in the same tick as the click. Those are usually cache hits, but a cold cache can get the popup blocked.

  `prepareSsoUrl()` does that work ahead of time and returns just the URL. `openSso()` now also accepts `{ ssoUrl }`, which it opens immediately — nothing is awaited first, so no blocker heuristic can fire.

  ```ts
  const { ssoUrl } = await prepareSsoUrl(client, { metadata });
  // ...later, directly in the click handler:
  await openSso(client, { ssoUrl });
  ```

  React gets `usePrepareSsoUrl()`, and `useOpenSso()` accepts either form.

  Existing `openSso(client, params)` calls are unaffected.

  Note the URL embeds a proof valid for 10 minutes. Past that SSO still opens and the user still logs in; only the anonymous-to-wallet identity link is dropped.

- [#287](https://github.com/frak-id/wallet/pull/287) [`d35e17b`](https://github.com/frak-id/wallet/commit/d35e17be398f74793f643f2ff7cc73b8a2c0df39) Thanks [@KONFeature](https://github.com/KONFeature)! - Advisory client-side `productScope` matching and product-aware reward display, for merchant surfaces that know which products are in view (a product page, a cart, or an order's line items).

  - New `ProductDetails` type (`@frak-labs/core-sdk`, also re-exported from `@frak-labs/core-sdk/rewards`): the set of purchase line-item fields a campaign's `productScope` can target — `productId`, `sku`, `name`, `quantity`, `unitPrice`, `totalPrice`. Mirrors the backend's allowlist exactly.
  - New `matchesProductScope(scope, product)` in `@frak-labs/core-sdk/rewards`: an advisory (display-hint only, never eligibility-gating), fail-open evaluator for those fields. The backend's `RuleConditionEvaluator` remains the sole authority on which purchases actually earn a reward.
  - `selectDisplayCampaign` / `selectBestReward` accept an optional `products: ProductDetails[]`. A `productScope`d campaign that matches **none** of them is deprioritized below every campaign that matches at least one — any-match, mirroring the backend, which pays out when any purchased line item matches. Ranking among matching campaigns is unchanged, and omitting `products` (or passing an empty array) reproduces the exact previous behavior. Both the live and the upcoming-campaign paths apply this.
  - `DisplayCampaign` and `BestReward` gain `matchedProducts?: ProductDetails[]` — the subset that matched the winning campaign's scope, so a surface can name the product behind the reward ("earn 10 € on <product>") instead of only showing the number. Left `undefined` for an unscoped winner, since no single product drove it.
  - `SharingPageProduct` now extends `ProductDetails`, so one array drives both the sharing-page product cards and reward selection, and the scope fields survive the RPC boundary.
  - New product sanitizers in `@frak-labs/core-sdk`: `sanitizeSharingProducts`, `sanitizeProductDetailsList`, `normalizeSharingProduct`, `normalizeProductDetails`, `coerceProductCandidates`, `decodeProductsParam`. They accept both a real array and a JSON-stringified one (server-rendered surfaces bind props as HTML attributes, which arrive as raw strings), coerce numeric fields from strings, and keep `imageUrl` / `link` only when they parse as `http(s)://` URLs.
  - New `isMatchedItemsBasis(reward)` in `@frak-labs/core-sdk/rewards`: whether a reward's value is computed over the `productScope`-matched line items (`percentOf: "matched_items_amount"`, or a `purchase.matchedAmount` / `purchase.matchedQuantity` `tierField`) rather than the whole basket. Distinct from a campaign merely carrying a `productScope` — a scoped campaign can still pay a percentage of the whole basket. Reward surfaces use it to render "% of eligible products" instead of "% of basket", and to suppress the basket-based worked example, which is meaningless on a matched-items basis.
  - The operator classification sets (`SCALAR_OPERATORS`, `ARRAY_OPERATORS`, `STRING_OPERATORS`, `EXISTENCE_OPERATORS`, `NEGATIVE_OPERATORS`) are now exported from `@frak-labs/core-sdk/rewards` as the single source of truth for which operand shape each `ConditionOperator` takes.
  - Numeric `productScope` comparisons (`gt`/`gte`/`lt`/`lte`/`between`) now compare numerically whenever both operands are numeric, including when one is a numeric string (`"79.90"`, or a price bound to an HTML attribute). Previously these fell back to a lexicographic compare, which ranked `"9"` above `"10"`.
  - `<frak-banner>`, `<frak-button-share>` and `<frak-post-purchase>` gain a single `products` attribute (and matching JSX prop) that feeds reward selection. `<frak-button-share>` and `<frak-post-purchase>` also forward it to the sharing page for product cards; `<frak-button-share>` previously dropped its product context at the click boundary.

- [#287](https://github.com/frak-id/wallet/pull/287) [`833c5a2`](https://github.com/frak-id/wallet/commit/833c5a23d1cf6f8e2390693faca691de181cce4e) Thanks [@KONFeature](https://github.com/KONFeature)! - SSO now carries a `frak-sso-v1` proof-of-possession for the anonymous client id.

  `openSso` signs the id it puts in the SSO URL, so the wallet can verify ownership before merging that identity into the wallet a user logs into or registers. Previously the id travelled unsigned and was trusted on arrival.

  The proof is always optional: clients with no key (pre-derivation ids) simply omit it and SSO works exactly as before.

### Patch Changes

- [#287](https://github.com/frak-id/wallet/pull/287) [`e3976ce`](https://github.com/frak-id/wallet/commit/e3976ce2b9af1f1f7a13e9999d63032a748e5d77) Thanks [@KONFeature](https://github.com/KONFeature)! - Removed dead public exports found to have zero callers anywhere in the monorepo, backend, or test suites:

  - `@frak-labs/core-sdk`: `getCache()` (the SDK-wide `withCache` layer is invalidated via `clearAllCache()`, which remains; no caller ever needed per-key invalidation).
  - `@frak-labs/frame-connector`: `MethodNotFoundError`, `InternalError` (RPC error sites construct `FrakRpcError` directly instead; `FrakRpcError` and `ClientNotFound` are unaffected).

  **BREAKING** if you imported either of these directly — nothing in this repo did.

- [#287](https://github.com/frak-id/wallet/pull/287) [`26c3402`](https://github.com/frak-id/wallet/commit/26c34023a0acbcc507827f185a63130ecb748935) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix `prepareSsoUrl()` (and `openSso()` through it) rejecting on browsers where no provable client id can be derived.

  Client id derivation needs WebCrypto and `localStorage`; when either is unavailable — Safari with all cookies blocked, for instance — it rejects rather than resolving `undefined`. `prepareSsoUrl()` propagated that, so `openSso()` rejected instead of opening SSO. It now degrades like every other action: the URL is built without a client id and without a proof, SSO opens, the user logs in, and only the anonymous-to-wallet identity link is dropped.

- Updated dependencies [[`e3976ce`](https://github.com/frak-id/wallet/commit/e3976ce2b9af1f1f7a13e9999d63032a748e5d77)]:
  - @frak-labs/frame-connector@1.3.0

## 1.2.1

### Patch Changes

- [#270](https://github.com/frak-id/wallet/pull/270) [`f08dae9`](https://github.com/frak-id/wallet/commit/f08dae9e4b03bf4d4cf9240f099eb6dd8fbc6cc7) Thanks [@KONFeature](https://github.com/KONFeature)! - Align the Web Components' built-in i18n default copy with the dashboard's first wording preset, and detect the page's declared language.

  - Built-in `buttonShare` / `banner` reward-title defaults now match the dashboard's first preset copy (en + fr).
  - New `detectPageLanguage()` util reads `<html lang>` before falling back to the browser language. Language now resolves as `metadata.lang`/config `lang` → `<html lang>` → browser → `en`, so a page authored in a given language renders matching SDK copy even when the visitor's browser is set to another language.

## 1.2.0

### Minor Changes

- [#263](https://github.com/frak-id/wallet/pull/263) [`9afaea3`](https://github.com/frak-id/wallet/commit/9afaea317fa7e2453c918b66d55e02dd611acbd9) Thanks [@srod](https://github.com/srod)! - Expose the raw per-audience rewards on `selectBestReward` / `BestReward`. The result now carries `referrerReward`, `refereeReward`, and the unformatted `minPurchaseValue` alongside the existing formatted fields, so surfaces can render a full reward breakdown (tier rows, percentage worked-examples) instead of just the headline amount.

## 1.1.6

### Patch Changes

- [#253](https://github.com/frak-id/wallet/pull/253) [`9cda98b`](https://github.com/frak-id/wallet/commit/9cda98ba7815d4e7a29b11c5997671b25e5a1fbb) Thanks [@KONFeature](https://github.com/KONFeature)! - 🎁 Let merchants replace the built-in gift icon on the post-purchase card and the referral banner with a custom illustration. The image is now read from the resolved SDK config (`components.postPurchase.imageUrl` / `components.banner.imageUrl`), so a dashboard-configured icon applies automatically; an explicit `imageUrl` prop still takes precedence, and both fall back to the default gift icon when unset.

- [#253](https://github.com/frak-id/wallet/pull/253) [`1b323a2`](https://github.com/frak-id/wallet/commit/1b323a2f1915d0cff8e4a52722e82cd2412ee20d) Thanks [@KONFeature](https://github.com/KONFeature)! - 🎯 Add `selectBestReward()` to expose the selected reward's `payoutType`, minimum purchase amount and lockup duration alongside its formatted string, so surfaces can adapt their display per reward type. Web Components now treat percentage-based rewards as "no reward": the `{REWARD}` placeholder is stripped (or the no-reward fallback is used) since a percentage carries no concrete amount to advertise.

- [#253](https://github.com/frak-id/wallet/pull/253) [`461237d`](https://github.com/frak-id/wallet/commit/461237daa253de89074cf475cbff7e415dec7ab7) Thanks [@KONFeature](https://github.com/KONFeature)! - 🐛 Fix `{REWARD}` placeholder handling in SDK copy. `applyRewardPlaceholder` now replaces every `{REWARD}` occurrence (not just the first), and the in-app banner strips the token instead of rendering it literally (in-app mode never resolves a reward).

## 1.1.5

### Patch Changes

- [#247](https://github.com/frak-id/wallet/pull/247) [`51c75cc`](https://github.com/frak-id/wallet/commit/51c75ccb58e021af89f3d06006b318f511ffc2c2) Thanks [@KONFeature](https://github.com/KONFeature)! - ⚡ Dynamically build the listener iframe `#preload=…` hash from the Frak components actually mounted on the page. Pages without any `frak-*` element skip the preload hint entirely; pages with one or more components push `preload=sharing`. `createIframe` now honours `config.preload` so any `setupClient` consumer benefits from the same behaviour.

- [#247](https://github.com/frak-id/wallet/pull/247) [`fa88de8`](https://github.com/frak-id/wallet/commit/fa88de8c22db74b58506f503dbd0f6255c1ba25f) Thanks [@KONFeature](https://github.com/KONFeature)! - Normalise OpenPanel analytics property keys to snake_case so they match the per-event convention (`merchant_id`, `flow_id`, `has_reward`) already used elsewhere in the codebase and by the backend filters. Renamed: `merchantId` → `merchant_id`, `sdkVersion` → `sdk_version`, `userAnonymousClientId` → `user_anonymous_client_id`, `referrerClientId` → `referrer_client_id`, `referrerWallet` → `referrer_wallet`, `walletStatus` → `wallet_status`. Fixes the backend's `properties.merchant_id` filter silently missing every SDK-emitted event (banner_impression, post_purchase_impression, share_button_clicked, sdk_initialized, sdk_iframe_connected, sdk_iframe_handshake_failed, user_referred_started).

## 1.1.4

### Patch Changes

- [#234](https://github.com/frak-id/wallet/pull/234) [`9a1798c`](https://github.com/frak-id/wallet/commit/9a1798cfe397f0b6b4dc4049f5d8bab0587cc4d7) Thanks [@KONFeature](https://github.com/KONFeature)! - 🐛 fix: match UI-triggering query-param keys case-insensitively, so links whose case is mangled in transit (email tools / browsers that lowercase URLs) still work.

  - `@frak-labs/components`: `?frakAction=share` now resolves regardless of case on both the key and the `share` value (`?FrakAction=Share`, `?frakaction=share`, …). The companion `link` / `placement` / `products` params are read and stripped case-insensitively too.
  - `@frak-labs/core-sdk`: `FrakContextManager` reads, updates and removes the `fCtx` referral key case-insensitively (`fctx`, `FCTX`, …); an exact-case key still wins when both variants are present. The encoded value is untouched — a base64url payload lowercased in transit remains unrecoverable, so this only covers key-casing.
  - New shared helpers `getQueryParamCaseInsensitive` / `deleteQueryParamCaseInsensitive` are exported from `@frak-labs/core-sdk` and back the matching above, keeping a single source of truth across the SDK packages.

## 1.1.3

### Patch Changes

- [#222](https://github.com/frak-id/wallet/pull/222) [`fc984f3`](https://github.com/frak-id/wallet/commit/fc984f3d16f6f2757983ad7bc6e0337ec509422a) Thanks [@KONFeature](https://github.com/KONFeature)! - Drop the `useReward` / `use-reward` opt-in on `<frak-button-share>`. The
  button now fetches the estimated reward whenever `text` contains the
  `{REWARD}` placeholder, and uses `no-reward-text` (or strips the
  placeholder) as the fallback. Same behaviour for placement configs:
  `components.buttonShare.useReward` is no longer read.

  This removes a footgun where `<frak-button-share use-reward …>` passed
  the empty-string HTML attribute value to a strict `=== true` check, so
  the placeholder stayed literal on real merchant pages despite the
  JSX-driven unit tests passing.

## 1.1.2

### Patch Changes

- [#219](https://github.com/frak-id/wallet/pull/219) [`2a4c95e`](https://github.com/frak-id/wallet/commit/2a4c95ee770b4eb48cd04c4a434f817643cc8c7a) Thanks [@KONFeature](https://github.com/KONFeature)! - Stop injecting default UTM flags when building attribution URLs. Previously `FrakContextManager.update` (and anything routing through `applyAttributionParams`) auto-filled `utm_medium=referral`, `via=frak`, and on V2 contexts also `utm_campaign` / `ref` from the context payload. This polluted merchant analytics and overrode codes integrators wanted to own.

  Only `utm_source` keeps its `frak` default; `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `via`, and `ref` are now opt-in via `AttributionParams`.

## 1.1.1

### Patch Changes

- [#205](https://github.com/frak-id/wallet/pull/205) [`2df08c0`](https://github.com/frak-id/wallet/commit/2df08c0286f5850b1fddf7a3250e89e4c05ee61a) Thanks [@KONFeature](https://github.com/KONFeature)! - Default `directExit` to `true` in `openSso()` when no `redirectUrl` is provided.

  Previously the JSDoc claimed `directExit` defaulted to `true` but the value was passed through as `undefined`. The SSO popup ended up stuck on the success screen because both the auto-redirect and the "Redirect now" button became no-ops. Callers that did not pass `directExit` (e.g. embedded apps using popup-only SSO) had to manually pass `directExit: true` to get the popup to close. The default is now applied at the action boundary so popup-only flows work out of the box.

## 1.1.0

### Minor Changes

- [#183](https://github.com/frak-id/wallet/pull/183) [`4d6e2ae`](https://github.com/frak-id/wallet/commit/4d6e2ae7f819eb226169f3c938e4d07607db9f50) Thanks [@KONFeature](https://github.com/KONFeature)! - ✨ feat: Add `preload` option to `FrakWalletSdkConfig` allowing consumers to specify which views inside the listener iframe should be preloaded. Defaults to `["sharing"]`.

- [#183](https://github.com/frak-id/wallet/pull/183) [`9ddf96b`](https://github.com/frak-id/wallet/commit/9ddf96b22b9c310c4c779b63c4088254e973344d) Thanks [@KONFeature](https://github.com/KONFeature)! - Remove the unused `DebugInfoGatherer` class from `@frak-labs/core-sdk`. The class was constructed once per `createIFrameFrakClient` call and its state was actively maintained on every RPC roundtrip via middleware (`setLastRequest` / `setLastResponse` / `updateSetupStatus`), but its single output method `client.debugInfo.formatDebugInfo()` was never called anywhere — zero consumers in `apps/`, `packages/`, sister `sdk/` packages, `example/`, `services/`, or `plugins/`. The only non-definition reference was a `vi.fn()` mock in `sdk/components/tests/vitest-setup.ts` to satisfy the `FrakClient` type shape.

  **Public API change**: `DebugInfoGatherer` is no longer exported from `@frak-labs/core-sdk`. The `debugInfo` field on `FrakClient` is removed. External consumers calling `client.debugInfo.formatDebugInfo()` would need to handle errors via their own error-reporting infrastructure (e.g. wrapping `client.request(...)` calls in try/catch and reporting via the merchant's existing observability stack).

  If SDK-side observability is desired in the future, the natural path is a typed `sdk_rpc_error` event emitted via the already-initialized `client.openPanel?.track(...)` (mirroring the `recordError` / `app_error` pattern in `packages/wallet-shared`). That would be a new feature, built fresh — not a revival of this class.

  **Removed files**:

  - `sdk/core/src/clients/DebugInfo.ts`
  - `sdk/core/src/clients/DebugInfo.test.ts` (28 unit tests)

  **Modified files**:

  - `sdk/core/src/clients/index.ts` — drop the `DebugInfoGatherer` re-export
  - `sdk/core/src/clients/createIFrameFrakClient.ts` — drop the import, the `new DebugInfoGatherer(...)` instantiation, the `setLastRequest` / `setLastResponse` middleware block, the `updateSetupStatus` chain, and the `debugInfo` field on the returned client object
  - `sdk/core/src/types/client.ts` — drop the `debugInfo` field from `FrakClient`
  - `sdk/components/tests/vitest-setup.ts` — drop the `debugInfo` mock from the `window.FrakSetup.client` test fixture

  **Bundle impact** (CDN, raw / gzip):

  | Bundle                                               |            Before |             After |               Δ raw |              Δ gzip |
  | ---------------------------------------------------- | ----------------: | ----------------: | ------------------: | ------------------: |
  | `sdk/core/cdn/bundle.js` (`window.FrakSDK`)          | 41.1 KB / 13.9 KB | 39.0 KB / 13.2 KB | **−2.1 KB (−5.2%)** | **−0.6 KB (−4.5%)** |
  | `sdk/components/cdn/loader.js` (always-loaded entry) | 47.6 KB / 15.5 KB | 45.5 KB / 14.9 KB | **−2.1 KB (−4.4%)** | **−0.6 KB (−4.0%)** |

  Combined: **−4.2 KB raw / −1.2 KB gzip** across the two CDN bundles.

- [#183](https://github.com/frak-id/wallet/pull/183) [`ec55f4a`](https://github.com/frak-id/wallet/commit/ec55f4a700d8169da58e24bf0dff68c082fa6994) Thanks [@KONFeature](https://github.com/KONFeature)! - Trim the public API surface of `@frak-labs/core-sdk` by removing 11 leaked internal helpers that had no consumer outside of the SDK itself. This shrinks the always-loaded `@frak-labs/components` CDN loader (`cdn/loader.js`) and the core SDK's IIFE bundle (`window.FrakSDK`) without changing any other code — every downstream package + every `import * as` consumer cascades to a smaller surface automatically.

  **Removed exports** (no named-import consumer found in `apps/`, `packages/`, `sdk/{components,react,legacy}`, `example/`, `services/`, `plugins/`):

  - `DebugInfoGatherer` (class, internal debug helper)
  - `LocalesKey` (type), `locales` (constant array)
  - `isV1Context`, `isV2Context` (FrakContext type guards)
  - `createIframe` (low-level — `setupClient` is the public entry)
  - `getCache` (cache primitive — `withCache` is the public wrapper)
  - `getSupportedLocale` (internal locale validator)
  - `isChromiumAndroid`, `isFrakDeepLink`, `toAndroidIntentUrl` (deep-link internals — `triggerDeepLinkWithFallback` is the public entry)
  - `isIOS` (browser detection — apps that need it import from `@frak-labs/app-essentials/utils/platform`)

  **Kept in the public API**: `createIFrameFrakClient`, `setupClient`, `ssoPopupFeatures`, `ssoPopupName`, `base64urlDecode`, `base64urlEncode`, `baseIframeProps`, `clearAllCache`, `compressJsonToB64`, `DEEP_LINK_SCHEME`, `decompressJsonFromB64`, `FrakContextManager`, `findIframeInOpener`, `formatAmount`, `generateSsoUrl`, `getBackendUrl`, `getClientId`, `getCurrencyAmountKey`, `getSupportedCurrency`, `isInAppBrowser`, `mergeAttribution`, `redirectToExternalBrowser`, `sdkConfigStore`, `trackEvent`, `triggerDeepLinkWithFallback`, `withCache` — plus all types and the entire `@frak-labs/core-sdk/actions` subpath.

  **Bundle size impact** (CDN, raw / gzip):

  - `sdk/core/cdn/bundle.js`: 47.1 KB / 16.0 KB → 41.1 KB / 13.9 KB (**−13%**)
  - `sdk/components/cdn/loader.js`: 59.0 KB / 19.7 KB → 49.5 KB / 16.2 KB (**−16% / −18%**)

  Internally these helpers remain available — they're still importable from their concrete modules (`@frak-labs/core-sdk/src/utils/inAppBrowser` etc.) for any future need, they're just no longer part of the public re-export surface.

### Patch Changes

- [#183](https://github.com/frak-id/wallet/pull/183) [`b1ac0d2`](https://github.com/frak-id/wallet/commit/b1ac0d207b225cc462b290a4c68b02b06600adac) Thanks [@KONFeature](https://github.com/KONFeature)! - Remove the `computeLegacyProductId` utility from the public API. It was only consumed internally by `openSso` (popup mode), where its return value (`keccak256(toHex(domain))`) was being passed as the SSO `merchantId` — but the backend `auth/login` endpoint validates `merchantId` as a UUID and silently drops the field, so the value never had any effect. `openSso` now resolves the real merchant UUID via `sdkConfigStore.resolveMerchantId()`, matching `frak_openSso`'s redirect-mode handler in the wallet listener and the existing `trackPurchaseStatus` / `ensureIdentity` flows.

- [#183](https://github.com/frak-id/wallet/pull/183) [`ec55f4a`](https://github.com/frak-id/wallet/commit/ec55f4a700d8169da58e24bf0dff68c082fa6994) Thanks [@KONFeature](https://github.com/KONFeature)! - Replace runtime `viem` imports with in-house equivalents in the four files that pulled viem into the SDK bundle. No public API change — these are all internal implementations, the `viem` peer dependency is still used for `Address` / `Hex` type imports.

  **Why**: `viem` v2's `BaseError` machinery (six `Object.defineProperty` calls per error subclass × ~5 sub-errors) plus its keccak/checksum/encoding stack was bleeding into the SDK bundle even though the SDK only needed a handful of helpers. Combined with rolldown's lazy-init treeshaking on the IIFE format, the leaked viem code also caused runtime crashes when calling `FrakSDK.processReferral` or `FrakSDK.computeLegacyProductId` from the CDN bundle (uninitialized `var Pe, Fe; ...` referenced by surviving consumer functions).

  **Changes**:

  - `sdk/core/src/utils/address.ts` (new) — minimal, dependency-free address helpers:
    - `isAddress` (regex shape check, no EIP-55 checksum — SDK never produces checksum-cased payloads, downstream consumers treat addresses case-insensitively)
    - `areAddressesEqual` (lowercase compare)
    - `addressToBytes` / `bytesToAddress` (fixed 20-byte conversion with a precomputed hex lookup table for the encode hot path)
  - `sdk/core/src/utils/FrakContext.ts` — swap `viem` `bytesToHex` / `hexToBytes` / `isAddress` → in-house `bytesToAddress` / `addressToBytes` / `isAddress`.
  - `sdk/core/src/utils/frakContextV2Codec.ts` — same swap (kept the `Address` type-only import).
  - `sdk/core/src/actions/referral/processReferral.ts` — swap `viem` `isAddressEqual` → `areAddressesEqual`.
  - `sdk/core/src/actions/wrapper/siweAuthenticate.ts` — drop `viem/siwe` `generateSiweNonce` import, inline a 96-hex-char nonce generator using `crypto.getRandomValues` (with a `Math.random` fallback for the rare environment without WebCrypto). Matches viem's nonce shape exactly.
  - `sdk/core/src/actions/wrapper/siweAuthenticate.test.ts` — drop the `viem/siwe` mock, assert nonce shape via `expect.stringMatching(/^[0-9a-f]{96}$/)`.

  **Bundle impact** (CDN, raw / gzip), from baseline before this trim → final:

  | Bundle                                               |            Before |             After |               Δ raw |             Δ gzip |
  | ---------------------------------------------------- | ----------------: | ----------------: | ------------------: | -----------------: |
  | `sdk/core/cdn/bundle.js` (`window.FrakSDK`)          | 46.7 KB / 15.9 KB | 41.1 KB / 13.9 KB |  **−5.7 KB (−12%)** | **−2.1 KB (−13%)** |
  | `sdk/components/cdn/loader.js` (always-loaded entry) | 60.3 KB / 20.0 KB | 49.5 KB / 16.2 KB | **−10.8 KB (−18%)** | **−3.8 KB (−19%)** |

  After this change, **zero** `viem` runtime code ships in either CDN bundle (verified: 0 hits for `BaseError`, `isAddress`, `keccak`, `@noble`, etc.). The `viem` peer dep is now type-only for SDK CDN consumers.

  **Side effect — IIFE crash fix**: The `window.FrakSDK.processReferral(...)` call previously threw `TypeError: Cannot read properties of undefined (reading 'has')` due to rolldown tree-shaking viem's lazy-init closures while keeping the consumer functions. Verified post-trim: `processReferral` / `FrakContextManager.parse` / `compressJsonToB64` / `getClientId` all work correctly when invoked from the IIFE bundle.

## 1.0.2

### Patch Changes

- [#156](https://github.com/frak-id/wallet/pull/156) [`33c2534`](https://github.com/frak-id/wallet/commit/33c2534b06b781a1d0c975b8ab400e9497eeac51) Thanks [@KONFeature](https://github.com/KONFeature)! - Cut the iframe handshake duration by emitting readiness from the listener as soon as RPC handlers are wired up, instead of waiting for a polled heartbeat.

  - SDK heartbeat drops from 1000 ms to 250 ms and is now a fallback discovery ping only (kept as a safety net for SDK/listener version skew during deployments).
  - SDK now injects `<link rel="preconnect">` hints for the wallet and backend origins before appending the iframe, so cold-cache partner sites don't pay the DNS/TLS round-trip on the handshake.
  - No public API changes. `createIFrameFrakClient`, `setupClient`, `waitForConnection`, and `waitForSetup` keep the exact same contract — they just resolve sooner.

## 1.0.1

### Patch Changes

- [#147](https://github.com/frak-id/wallet/pull/147) [`6e64da9`](https://github.com/frak-id/wallet/commit/6e64da91da66c4b6e02b430005c908eecf2e42aa) Thanks [@KONFeature](https://github.com/KONFeature)! - Allow UTM/attribution defaults from SDK config and backend-driven config. Priority: per-call override > backend config > SDK config > hardcoded fallbacks. Exposes `mergeAttribution` helper and `AttributionDefaults` type (excludes per-product `utmContent`).

- [#147](https://github.com/frak-id/wallet/pull/147) [`d55d777`](https://github.com/frak-id/wallet/commit/d55d777f2713c57d8f95fb35ade13fcd7b018ed9) Thanks [@KONFeature](https://github.com/KONFeature)! - Replace the V2 `FrakContext` wire format (JSON + base64url) with a compact binary layout: a 1-byte header (4 version bits + `has_c`/`has_w` flags + reserved bits) followed by raw UUID/address bytes and a big-endian uint32 timestamp. The resulting `fCtx` URL parameter is ~65% shorter across all variants (e.g. anonymous `c`-only drops from ~154 to 50 chars; hybrid `c`+`w` drops from ~220 to 76 chars). V1 payloads (20-byte wallet address) are unchanged and still recognized via length-based disambiguation.

  `encodeFrakContextV2` now strictly validates that `m` and `c` are canonical UUIDs and that `t` fits in a uint32; invalid contexts return `undefined` from `FrakContextManager.compress`. Reserved header bits are checked on decode to keep future versions forward-compatible.

- [#147](https://github.com/frak-id/wallet/pull/147) [`799b5c9`](https://github.com/frak-id/wallet/commit/799b5c91e6cfd4453d6daf8db826c8a2e9dc2910) Thanks [@KONFeature](https://github.com/KONFeature)! - Extend `FrakContextV2` to carry an optional wallet address (`w`) and make the anonymous clientId (`c`) optional. A valid V2 context now only requires `m` (merchantId) + `t` (timestamp) plus at least one sharer identifier (`c` or `w`). When the sharer is authenticated, the wallet becomes the preferred identity signal — global, WebAuthn-bound, and durable across localStorage clears. `processReferral` self-referral detection and URL replacement (`alwaysAppendUrl`) prefer wallet match over clientId when both are available. `w` is validated with `isAddress()` on both compress and decompress to guard `isSelfReferral` against crafted URLs.

  **Privacy note:** wallet addresses now appear in `fCtx` URL payloads, outbound share events, and SDK analytics (`user_referred_started`). The `ref` UTM param is intentionally kept clientId-only and never falls back to wallet.

  **Backend observers:** the `referral` interaction V2 source_data now carries an optional `referrerWallet` field alongside `referrerClientId` / `referrerMerchantId`. Downstream indexers and analytics consumers should treat `referrerWallet` as the strongest referrer identity when present.

- [#145](https://github.com/frak-id/wallet/pull/145) [`e8786d1`](https://github.com/frak-id/wallet/commit/e8786d1ddfabd5354617d7049a65084ede5b4b3a) Thanks [@KONFeature](https://github.com/KONFeature)! - Drop console.log during build

- [#147](https://github.com/frak-id/wallet/pull/147) [`3fb1915`](https://github.com/frak-id/wallet/commit/3fb1915a0d5d4fcd92af196afb3332f5814c87dc) Thanks [@KONFeature](https://github.com/KONFeature)! - Review SDK analytics events against business KPIs. Removed events that don't map to dashboarded metrics (`wallet_button_clicked`, `share_error_debug_copied`, `modal_step_completed`, `install_code_success_modal_viewed`, `sharing_link_generated`, `user_referred_error`, `sdk_iframe_heartbeat_timeout`, `onboarding_keypass_opened`, `onboarding_step_advanced`) and trimmed bloated payloads (e.g. `debug_info` from `share_modal_error`). Consolidated redundant events into outcome-based terminal events: `banner_resolved { outcome }` (replaces `banner_clicked` + `banner_dismissed`) and `notification_opt_in_resolved { outcome }` (5 events → 1). Added coverage for gaps: `sharing_link_shared` / `sharing_link_copied` with unified `source` across all 5 entry points, auto-tracked `wallet_modal_opened` / `wallet_modal_closed`, `inapp_redirect` as an identity-merge source, and `sdk_init_failed` for CDN bootstrap failures. Full reference in `docs/openpanel-events.md`.

## 1.0.0

### Major Changes

- [#143](https://github.com/frak-id/wallet/pull/143) [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822) Thanks [@KONFeature](https://github.com/KONFeature)! - ### Breaking changes

  - **Removed `fetchMerchantId`, `resolveMerchantId`, and `clearMerchantIdCache`** — Merchant resolution is now handled by the new `sdkConfigStore`. Use `sdkConfigStore` and `clearAllCache` instead.
  - **Removed `HandshakeResponse` client lifecycle event** — Replaced by the new `ResolvedConfigEvent` (`"resolved-config"`), which carries richer data including `merchantId`, `domain`, `allowedDomains`, `sourceUrl`, and optional `sdkConfig`.
  - **`LocalizedI18nConfig` no longer accepts CSS URL strings** — Only inline `{ [key: string]: string }` objects are supported. URL-based i18n (`\`${string}.css\``) has been removed.
  - **`config.metadata.name` is now optional** — The `name` field in `FrakWalletSdkConfig.metadata` is no longer required; it can be resolved from backend config.
  - **IFrame client handshake refactored** — The client now resolves merchant config client-side (via `sdkConfigStore`) before sending a `resolved-config` event to the iframe, replacing the previous server-driven handshake flow.

### Minor Changes

- [#143](https://github.com/frak-id/wallet/pull/143) [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822) Thanks [@KONFeature](https://github.com/KONFeature)! - ### New features

  - **New actions**: `displaySharingPage`, `getMergeToken`, `getUserReferralStatus`, and `setupReferral` (with `REFERRAL_SUCCESS_EVENT` constant).
  - **New RPC methods**:
    - `frak_displaySharingPage` — Display a sharing page with product info and sharing buttons. Resolves on first user action (share/copy).
    - `frak_getUserReferralStatus` — Get the current user's referral status on this merchant. Returns `null` when identity cannot be resolved.
    - `frak_getMergeToken` — Get a merge token for the current anonymous identity, used by in-app browser redirect flows to preserve identity across WebView → system browser transitions.
  - **Updated RPC methods**:
    - `frak_displayModal` — Now accepts an optional `placement` parameter.
    - `frak_displayEmbeddedWallet` — Now accepts an optional `placement` parameter.
    - `frak_prepareSso` / `frak_openSso` — `name` parameter is now optional.
    - `frak_sendInteraction` — `sharing` interaction type now accepts `sharingTimestamp` (epoch seconds for backend correlation) and `purchaseId` (merchant order ID linking sharing to a purchase).
  - **New types**: `DisplaySharingPageParamsType`, `DisplaySharingPageResultType`, `SharingPageProduct`, `UserReferralStatusType`, `MerchantConfigResponse`, `ResolvedPlacement`, `ResolvedSdkConfig`, `SdkResolvedConfig`.
  - **Caching system**: New `withCache` utility with LRU map for inflight deduplication and SWR-style caching. Exposed via `withCache`, `getCache`, and `clearAllCache`.
  - **In-app browser utilities**: `isInAppBrowser`, `isIOS`, and `redirectToExternalBrowser` for detecting and escaping in-app browsers.
  - **`sdkConfigStore`**: Centralized store for resolving and caching merchant/SDK configuration with cache-scoping by domain and language.
  - **`waitForBackendConfig` option**: New config flag to control whether components wait for backend config before rendering.
  - **New DOM event model**: `setupReferral` dispatches a `"frak:referral-success"` event on `window` when a valid referral context is found in the URL and successfully tracked. Components (e.g. `<frak-banner>`) listen for this to display referral success state.
  - **Iframe lifecycle events**:
    - New `"resolved-config"` client→iframe event carries the full resolved context (`merchantId`, `domain`, `allowedDomains`, `sourceUrl`, `sdkConfig`) to the iframe.
    - `"redirect"` event now supports `openInNewTab` flag for opening URLs in a new tab via `window.open(_blank)` with user activation delegation (Safari popup support).

## 0.2.1

### Patch Changes

- [#137](https://github.com/frak-id/wallet/pull/137) [`42b83e7`](https://github.com/frak-id/wallet/commit/42b83e79adaabcc9b67ce88ddb95075046c379e4) Thanks [@KONFeature](https://github.com/KONFeature)! - Add support for anonymous sharing link creation

## 0.2.0

### Minor Changes

- [#133](https://github.com/frak-id/wallet/pull/133) [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98) Thanks [@srod](https://github.com/srod)! - SDK v2: Add `ensureIdentity` action, `merchantId` session persistence, `trackArrival` action, SSO param generation and redirect handling. Add `clientId` to iframe URL params and analytics events. Hide internal types and fix `QueryOptions` generic.

### Patch Changes

- [#133](https://github.com/frak-id/wallet/pull/133) [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98) Thanks [@srod](https://github.com/srod)! - Fix iPad detection for iPadOS 13+ Macintosh UA, iOS in-app browser redirect via x-safari-https scheme, Android intent URL Play Store redirect, arrival interaction clientId race condition, purchase status tracking with merchantId and anonymous user support, and Chrome Android deep link confirmation bar.

- Updated dependencies [[`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98)]:
  - @frak-labs/frame-connector@0.2.0

## 0.1.1

### Patch Changes

- [#127](https://github.com/frak-id/wallet/pull/127) [`5947e2e`](https://github.com/frak-id/wallet/commit/5947e2ebfd449ebf54b2a1e9e311795419f26991) Thanks [@srod](https://github.com/srod)! - Improve tracking of the user_referred events with multiple sub events

## 0.1.0

### Patch Changes

- [#113](https://github.com/frak-id/wallet/pull/113) [`3b111c4`](https://github.com/frak-id/wallet/commit/3b111c44109e7bd23e2b7fbe4056b8c153af101d) Thanks [@KONFeature](https://github.com/KONFeature)! - Review inter frame communication (sso <> wallet | sdk <> wallet)

- [#113](https://github.com/frak-id/wallet/pull/113) [`2ff23da`](https://github.com/frak-id/wallet/commit/2ff23dad85825d0b28ea1b4ad743f37405711b01) Thanks [@KONFeature](https://github.com/KONFeature)! - Publish @frak-labs/frame-connector as a standalone package - a type-safe RPC layer for cross-window postMessage communication

- Updated dependencies [[`3b111c4`](https://github.com/frak-id/wallet/commit/3b111c44109e7bd23e2b7fbe4056b8c153af101d), [`2ff23da`](https://github.com/frak-id/wallet/commit/2ff23dad85825d0b28ea1b4ad743f37405711b01)]:
  - @frak-labs/frame-connector@0.1.0

## 0.0.19

### Patch Changes

- [#108](https://github.com/frak-id/wallet/pull/108) [`ac15f08`](https://github.com/frak-id/wallet/commit/ac15f0807d63776520f9f954148da1ac87d7bd7b) Thanks [@KONFeature](https://github.com/KONFeature)! - Round reward amount instead of ceiling them in the UI

## 0.0.18

### Patch Changes

- [#105](https://github.com/frak-id/wallet/pull/105) [`2538a52`](https://github.com/frak-id/wallet/commit/2538a52bcd2ff9b55bddd12a07c7309a28d29b7e) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix openpanel analytics

## 0.0.17

### Patch Changes

- [#103](https://github.com/frak-id/wallet/pull/103) [`333691e`](https://github.com/frak-id/wallet/commit/333691ec7b35768368731584c842d093cef61c05) Thanks [@KONFeature](https://github.com/KONFeature)! - Add analytics tracking within the SDK

## 0.0.16

### Patch Changes

- [#93](https://github.com/frak-id/wallet/pull/93) [`1772437`](https://github.com/frak-id/wallet/commit/1772437ef7aee3e920de32b721df212c0c8a085b) Thanks [@srod](https://github.com/srod)! - Handle new `redirect` lifecycle event to exit social inapp browser

## 0.0.15

### Patch Changes

- [#76](https://github.com/frak-id/wallet/pull/76) [`6afe559`](https://github.com/frak-id/wallet/commit/6afe5598b1a0be7642499c4d230bea882cd862ca) Thanks [@srod](https://github.com/srod)! - 🔧 Update import paths for CborEncoder and CborDecoder to include index.js

## 0.0.14

### Patch Changes

- [#73](https://github.com/frak-id/wallet/pull/73) [`4dc9621`](https://github.com/frak-id/wallet/commit/4dc962139594cc8aed9699d918f0cde692325709) Thanks [@srod](https://github.com/srod)! - ✨ Initialize components SDK in loader

## 0.0.13

### Patch Changes

- [#68](https://github.com/frak-id/wallet/pull/68) [`6c4b99c`](https://github.com/frak-id/wallet/commit/6c4b99caafc1a144edd8ac71e0dabe4d0a38248f) Thanks [@KONFeature](https://github.com/KONFeature)! - Remove `www.` prefix from domain when calculating the productId

## 0.0.12

### Patch Changes

- [`0cd5358`](https://github.com/frak-id/wallet/commit/0cd53582925ba5bd0c3620a1b61bf4e377b88372) Thanks [@srod](https://github.com/srod)! - ✨ Open Wallet embedded when receiving a shared link

## 0.0.11

### Patch Changes

- [`cc0e807`](https://github.com/frak-id/wallet/commit/cc0e807add74165ac56ebd3289c1d5e90bd367b9) Thanks [@srod](https://github.com/srod)! - ✨ Add BUILD_TIMESTAMP to components for dynamic CDN loading

## 0.0.10

### Patch Changes

- [#56](https://github.com/frak-id/wallet/pull/56) [`fdfcdbf`](https://github.com/frak-id/wallet/commit/fdfcdbf0133fd71dd89b87b061988c0c8225c8c0) Thanks [@KONFeature](https://github.com/KONFeature)! - Remove unused modal `metadata.context` properties

- [#56](https://github.com/frak-id/wallet/pull/56) [`1764657`](https://github.com/frak-id/wallet/commit/176465722aafb9e392bcb62d6b504c6521ab71f8) Thanks [@KONFeature](https://github.com/KONFeature)! - Add `i18n` properties on both embedded and modal request metadata for per modal customizations

- [#56](https://github.com/frak-id/wallet/pull/56) [`a759718`](https://github.com/frak-id/wallet/commit/a759718b2ff4cb6be21a7b8cb535299d0517f99f) Thanks [@KONFeature](https://github.com/KONFeature)! - - Update the config object to support customized `i18n` translation (deprecate the previous `metadata.xxx` properties in favor of custom i18n)

  - Move the css properties on the FrakConfig to the new customizations object

- [#57](https://github.com/frak-id/wallet/pull/57) [`5951f94`](https://github.com/frak-id/wallet/commit/5951f94b7dd5fd7e655df00e85f1d7bab03cfaaa) Thanks [@KONFeature](https://github.com/KONFeature)! - Remove `lz-string` compression of msg, add CBOR encoding / decoding

## 0.0.9

### Patch Changes

- [`2381c27`](https://github.com/frak-id/wallet/commit/2381c274dc6240eeb96f9fd7683315ee4f052aea) Thanks [@srod](https://github.com/srod)! - ✨ Add currency support in config

## 0.0.8

### Patch Changes

- [`aa3c9f5`](https://github.com/frak-id/wallet/commit/aa3c9f5faf690110f4c5de5700c5e825e731941c) Thanks [@srod](https://github.com/srod)! - ✨ Build all SDK with rslib
  ✨ Build components SDK as a library to be published on NPM
  ✨ Refactor component loader for CDN distribution

## 0.0.7

### Patch Changes

- [`2b0c2d3`](https://github.com/frak-id/wallet/commit/2b0c2d3f2f78a3ccf1eb8be1602fb72ab4a39aaf) Thanks [@srod](https://github.com/srod)! - 🐛 Fix double publish

## 0.0.6

### Patch Changes

- [`0a82e0c`](https://github.com/frak-id/wallet/commit/0a82e0c6ea117a36ed2459fd682af52605922733) Thanks [@srod](https://github.com/srod)! - Add new config `position` to `frak-button-wallet`

## 0.0.5

### Patch Changes

- [`fef225f`](https://github.com/frak-id/wallet/commit/fef225ff27b381f0b4f4575f99e44b9dc1400d03) Thanks [@KONFeature](https://github.com/KONFeature)! - Move `hearbeat` event to `clientLifecycle` events

- [`fef225f`](https://github.com/frak-id/wallet/commit/fef225ff27b381f0b4f4575f99e44b9dc1400d03) Thanks [@KONFeature](https://github.com/KONFeature)! - Add `handshake` and `handshake-response` events to compute the reslving context when not available

- [`64e1a8e`](https://github.com/frak-id/wallet/commit/64e1a8eee7bde61cf1fbe1ce269bfdf66f1253f7) Thanks [@KONFeature](https://github.com/KONFeature)! - Add the option to specify a `targetInteraction` for sharing modal and the `ButtonShare` component

## 0.0.4

### Patch Changes

- [`ab40feb`](https://github.com/frak-id/wallet/commit/ab40feb34e0e720027cba6090a70bf5a7aa1c867) Thanks [@KONFeature](https://github.com/KONFeature)! - Support new `retail` product types + retail related interactions

## 0.0.2

### Patch Changes

- [`b18a684`](https://github.com/frak-id/wallet/commit/b18a6841e5faa3523f178603729b7b4f6fe8dea7) Thanks [@srod](https://github.com/srod)! - Initial publish
