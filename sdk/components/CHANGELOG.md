# @frak-labs/components

## 1.8.0

### Minor Changes

- [#541](https://github.com/frak-id/wallet/pull/541) [`f4a1332`](https://github.com/frak-id/wallet/commit/f4a133201c662cd089d98a0d737fddf1cf9b46e2) Thanks [@frak-atelier](https://github.com/apps/frak-atelier)! - Estimated rewards of a subscription campaign carry an optional `subscription` block: the rewards of each range of plan steps (`steps`, step 1 being the first payment), and what earns the steps after the first payment (`stepBy`: each paid cycle, each amount paid, or each period subscribed; absent means cycle). `selectBestReward` ranks such a campaign by its whole plan. Its `formatted` stays a bare amount or percentage, and the new `upTo` flag lets a surface word it; the plan itself comes back on `BestReward.subscription`. A plan mixing money with an uncapped share of the payment has no ceiling: its `formatted` is the money floor (fixed and capped steps), flagged `from` instead of `upTo`, and `isPlanReward(best)` tells a plan whether or not it has a figure. `rewardPrefixBefore` reads an "up to" / "from" a template already writes before a placeholder.
  
  The web components read a plan as "up to 30 €" / "jusqu’à 30 €", or "from 10 €" / "à partir de 10 €" for a floor, in the page language. A `{REWARD}` template already saying "up to", "from", "jusqu'à" or "à partir de" before the placeholder is not doubled, and its wording is swapped when it contradicts the figure. `<frak-post-purchase>` now picks and words its reward like `<frak-button-share>`, and the ambassador page, the wallet badge and the post-purchase card have plan wording of their own.
  
  `selectDisplayCampaign` and `selectBestReward` take an optional `rewardKind` (`"subscription"` or `"purchase"`, exported as `RewardKind`) so a page advertises what its order can earn. `"purchase"` never selects a subscription campaign; `"subscription"` prefers one and falls back to the purchase campaigns a subscription checkout also earns (those not excluding subscription orders); unset keeps the best of every campaign. `<frak-button-share>`, `<frak-button-wallet>`, `<frak-banner>`, `<frak-post-purchase>` and `<frak-ambassador>` take it as the `reward-kind` attribute, a placement's `rewardKind` wins over it, and the sharing page opened by the component receives it too. `parseRewardKind` is exported from `@frak-labs/core-sdk/rewards` to narrow an untrusted value to a `RewardKind`, `getInstallUrl` takes a `rewardKind` (an unknown value is dropped), and the `displayModal` and `displaySharingPage` RPC metadata carry an optional `rewardKind`.
  
  `getInstallUrl` also takes a `targetInteraction`, carried as `interaction` on the install link, and `parseInteractionTypeKey` is exported from `@frak-labs/core-sdk/rewards` to narrow an untrusted value. `InteractionTypeKey` gains the keys a campaign can already carry and the type did not list: `referral_signup`, `game_join` and a bare `custom`. `<frak-post-purchase>` opens its sharing page and builds its claim link for the `purchase` interaction, so both advertise the reward of the card. The reward text of a component now follows a change of `reward-kind`, placement or products after first render, and the install links of `<frak-post-purchase>` and `<frak-ambassador>` are rebuilt with it.

### Patch Changes

- [#666](https://github.com/frak-id/wallet/pull/666) [`4b15458`](https://github.com/frak-id/wallet/commit/4b15458292d070c042953409f119768f10d00f9a) Thanks [@srod](https://github.com/srod)! - The components now render with Preact 11.3.0. No API or behavior change.

- [#657](https://github.com/frak-id/wallet/pull/657) [`8b99156`](https://github.com/frak-id/wallet/commit/8b9915684a81e3a2f05d74a4f8e2c173f4d15712) Thanks [@srod](https://github.com/srod)! - On a page that names its merchant, the share button shows its reward sooner. The `components.js` shim now starts the reward and config requests, and downloads the share button's files, while `loader.js` is still on its way, instead of after it arrives. A page that does not name its merchant loads exactly as before. The shim is now an IIFE, so none of its names reach the page.
- Updated dependencies [[`e22bf07`](https://github.com/frak-id/wallet/commit/e22bf07c7d60f32a7b05b002b78ff278d6344412), [`e8337cf`](https://github.com/frak-id/wallet/commit/e8337cf45662494e548b767508417abae862fa22), [`f4a1332`](https://github.com/frak-id/wallet/commit/f4a133201c662cd089d98a0d737fddf1cf9b46e2)]:
  - @frak-labs/core-sdk@1.10.0

## 1.7.1

### Patch Changes

- Updated dependencies [[`5729264`](https://github.com/frak-id/wallet/commit/572926448ca192ac88b458fdc0a29b8b8ac4cc9c)]:
  - @frak-labs/core-sdk@1.9.1

## 1.7.0

### Minor Changes

- [#643](https://github.com/frak-id/wallet/pull/643) [`c104514`](https://github.com/frak-id/wallet/commit/c1045146e39d99dbe127dc826c988584a21584c1) Thanks [@srod](https://github.com/srod)! - `<frak-banner>` explains a referral reward boosted by a Frak promotion, with the referred visitor's own regular amount and the last day ("Offre spéciale Noël Frak double vos gains : jusqu'à 10 € au lieu de 5 €, jusqu'au 31 décembre."). When the banner uses the SDK's own description, the notice takes its place. When a description is passed as `referral-description` or set in the dashboard, it is kept and the notice goes on a line under it; this is always the case on Shopify, whose theme block passes the storefront's translated text. Without a promotion, the banner is unchanged.

- [#641](https://github.com/frak-id/wallet/pull/641) [`082d5bc`](https://github.com/frak-id/wallet/commit/082d5bc2e4a7c092c266376e565ce0503a94bd7e) Thanks [@srod](https://github.com/srod)! - `<frak-ambassador>` and `<frak-post-purchase>` explain a reward boosted by a Frak promotion. When a promotion is live, a short notice gives the brand's own amount and the last day ("Frak double vos gains : jusqu'à 36 € au lieu de 18 €, jusqu'au 31 décembre."), under the reward heading on the ambassador page and under the message on the post-purchase card. Without a promotion, the ambassador page is unchanged.
  
  The post-purchase card's buttons no longer wrap onto two lines on narrow screens, promotion or not: they stay beside the gift while they fit there on one line, and otherwise move to their own row under it. The Frak logo always sits at the bottom right.

- [#644](https://github.com/frak-id/wallet/pull/644) [`a208a4e`](https://github.com/frak-id/wallet/commit/a208a4e2a7cf540a3b757f5b815e2d9d4ce6f024) Thanks [@srod](https://github.com/srod)! - `<frak-button-share>` strikes through the brand's regular amount when a Frak promotion boosts the reward: "Partagez et gagnez ~~18 €~~ 36 € !". Screen readers hear "36 € au lieu de 18 €" instead. Only a label that shows the amount (`{REWARD}`) changes; any other label, and every label without a promotion, is unchanged.

### Patch Changes

- [#642](https://github.com/frak-id/wallet/pull/642) [`cf4de0b`](https://github.com/frak-id/wallet/commit/cf4de0b15b0446f436ad801b94b8d1126bcce363) Thanks [@srod](https://github.com/srod)! - `<frak-post-purchase>`: the share button's coin icon no longer carries the `button` class, so a merchant's `.button` styles reach the post-purchase buttons only. A theme with full-width buttons stretched the icon to half the button and pushed the label onto two lines.

- [#644](https://github.com/frak-id/wallet/pull/644) [`6476a36`](https://github.com/frak-id/wallet/commit/6476a361343b85c45496d4ebb7a69ef868d8cda9) Thanks [@srod](https://github.com/srod)! - When a component's `target-interaction` or `products` changes after it is on the page, the reward it shows now follows the new campaign. If the new best reward is a percentage, or no reward matches any more, the old amount and its promotion are cleared instead of staying on screen, and a response for the previous attributes that arrives late is ignored.
- Updated dependencies [[`082d5bc`](https://github.com/frak-id/wallet/commit/082d5bc2e4a7c092c266376e565ce0503a94bd7e), [`9b0730f`](https://github.com/frak-id/wallet/commit/9b0730fb6f54f45073d927903ac495b29c268b45), [`a48c7ea`](https://github.com/frak-id/wallet/commit/a48c7eaf4acd8f63f701a601bae64fd5e4be7c46)]:
  - @frak-labs/core-sdk@1.9.0

## 1.6.4

### Patch Changes

- [#610](https://github.com/frak-id/wallet/pull/610) [`f120f61`](https://github.com/frak-id/wallet/commit/f120f618b0fe855b6c26e41b60d4de766064ca87) Thanks [@srod](https://github.com/srod)! - The anonymous id's key is now created, signed with and hashed by the browser's WebCrypto, so the pure-JS crypto library is no longer in your bundle: each action that carries the id is about 15 kB gz lighter (`getClientId` 19.7 → 4.6 kB, `createIFrameFrakClient` 27.2 → 12.0 kB), and the components `loader.js` drops from 37 to 22 kB. The library still loads on its own, as a separate file, where WebCrypto is missing (pages served over plain HTTP), and once for a key stored before the SDK kept its public half. Ids and proofs are unchanged, and a key stored by an earlier version keeps its id.

- [#612](https://github.com/frak-id/wallet/pull/612) [`abc0cd7`](https://github.com/frak-id/wallet/commit/abc0cd7468abb466eda6865cddf150c92172377a) Thanks [@srod](https://github.com/srod)! - Production builds with webpack, Next or Vite now work with the npm packages. Their `exports` maps no longer publish the `development` and `production` conditions, which sent those bundlers to TypeScript source they could not resolve (`Can't resolve './config'`, `Failed to resolve entry for package "@frak-labs/frame-connector"`). The code entries now resolve to `dist/`, as they already did with esbuild; core-sdk's test fixtures stay JSON files under `src/`.

- [#599](https://github.com/frak-id/wallet/pull/599) [`701e727`](https://github.com/frak-id/wallet/commit/701e727517dcf41d775da5c6919b27d7a6025d7b) Thanks [@srod](https://github.com/srod)! - On pages that already name their merchant (`metadata.merchantId`, or the id the SDK kept from a previous page), the share button and the other components appear sooner: the loader starts downloading a component's shared chunks at the same moment as the component itself. Other pages load as before, so the button never shows before its reward can.
- Updated dependencies [[`f120f61`](https://github.com/frak-id/wallet/commit/f120f618b0fe855b6c26e41b60d4de766064ca87), [`abc0cd7`](https://github.com/frak-id/wallet/commit/abc0cd7468abb466eda6865cddf150c92172377a), [`0c7175d`](https://github.com/frak-id/wallet/commit/0c7175dd398d35da3e7cfe2385605025f8dcc349), [`bf2ddb0`](https://github.com/frak-id/wallet/commit/bf2ddb0200495db2747d7e7f6071283630b2da47)]:
  - @frak-labs/core-sdk@1.8.1
  - @frak-labs/frame-connector@1.8.1

## 1.6.3

### Patch Changes

- [#582](https://github.com/frak-id/wallet/pull/582) [`c8d0224`](https://github.com/frak-id/wallet/commit/c8d0224ea2171818eca17a1d5894c67bd484cb0a) Thanks [@srod](https://github.com/srod)! - Reward amounts show as soon as the SDK is set up. New `getMerchantRewards()` reads the merchant's rewards from the backend without the wallet iframe (5 min cache, memory and `localStorage`, so a new session within that window makes no request), `setupClient` starts it early, `getMerchantInformation()` is built on it, and the share button, banner and ambassador page no longer wait for the client. They wait only for setup, which `sdkConfigStore.isScoped` now reports; `setupClient` publishes the environment before it. The page hands what it fetched to the listener through a new `merchant-rewards` lifecycle event.
  
  `getMerchantInformation()` (and so `useGetMerchantInformation()`) can now reject with a plain `Error` when the rewards request fails, not only with a `FrakRpcError`; the hook's error type is now `FrakRpcError | Error`.

- [#581](https://github.com/frak-id/wallet/pull/581) [`5556326`](https://github.com/frak-id/wallet/commit/5556326dd3aeb2dd30d4e32cd0b5ad00db7eaabb) Thanks [@KONFeature](https://github.com/KONFeature)! - The SDK now sends its analytics events to Frak's PostHog project instead of OpenPanel, through a small built-in client (no `posthog-js`, no `@openpanel/web` dependency, no cookie). Events stay anonymous: they are keyed on the SDK client id, never tied to a person profile on the merchant page, and carry `sdk_version`, `merchant_id`, `domain` and, once connected, the user's `wallet`. The merchant page keeps one analytics session in `sessionStorage`, shared with the wallet iframe through a `sessionId` parameter on the listener URL and `sdkSessionId` on `resolved-config`. No exception or page view is collected on the merchant page.
  
  `FrakClient.openPanel` is replaced by `FrakClient.analytics` (`SdkAnalytics`: `capture`, `register`, `flush`, `distinctId`, `sessionId`); on the CDN build, `window.FrakSetup.client.openPanel` is gone the same way. `trackEvent(client, event, properties)` is called as before with a `FrakClient` and now reads `client.analytics`: its first parameter is typed `Pick<FrakClient, "analytics">`, so a hand-built `{ openPanel }` object no longer type-checks. `createSdkOpenPanel` and `createPostHogMirror` are removed; `getSdkAnalytics()` returns the page's analytics client. `destroy()` releases it, and the last client destroyed on a page flushes and detaches it.
  
  Every URL an event carries (page URL, referrer, or any URL inside a property) keeps only its `utm_*` query parameters: every other parameter, the fragment and any credentials are dropped before sending. `createPostHogClient` and `getStoredId` are exported for Frak's own apps; they are not part of the documented API and may change in any release.
  
  `minor` on `core-sdk` despite the removals: `openPanel` exposed a third-party client so the SDK could send its own events, and nothing outside Frak's packages had a reason to call it; the documented actions and components are unchanged, and `trackEvent` keeps its call shape. An integrator who did read `client.openPanel` should switch to `client.analytics`.
- Updated dependencies [[`c8d0224`](https://github.com/frak-id/wallet/commit/c8d0224ea2171818eca17a1d5894c67bd484cb0a), [`5556326`](https://github.com/frak-id/wallet/commit/5556326dd3aeb2dd30d4e32cd0b5ad00db7eaabb)]:
  - @frak-labs/core-sdk@1.8.0

## 1.6.2

### Patch Changes

- [#553](https://github.com/frak-id/wallet/pull/553) [`a25daad`](https://github.com/frak-id/wallet/commit/a25daadbcb3a3253956d94cb3e355b3f92d41164) Thanks [@srod](https://github.com/srod)! - Each web component's CDN chunk now carries only its own default strings instead of every component's copy in the shared `jsxRuntime` chunk, which drops from 13.9 KB to 9.0 KB gzipped; `@frak-labs/components/i18n/defaults` keeps its shape.
- Updated dependencies [[`ea0b2ae`](https://github.com/frak-id/wallet/commit/ea0b2aef8fd3d3100aff2e0ac366bfd1851f154d), [`e723622`](https://github.com/frak-id/wallet/commit/e7236223cb7069341294001d0b1371faff60c79d), [`dd4f038`](https://github.com/frak-id/wallet/commit/dd4f038b408d1d1c9270c4bd38a988a53950b51f), [`bec13f0`](https://github.com/frak-id/wallet/commit/bec13f080a7e762d71b996c881662e3d7432121e)]:
  - @frak-labs/core-sdk@1.7.4

## 1.6.1

### Patch Changes

- [#522](https://github.com/frak-id/wallet/pull/522) [`8ddbc4c`](https://github.com/frak-id/wallet/commit/8ddbc4cbd5ca373dc780265cda768f9b9839644f) Thanks [@srod](https://github.com/srod)! - Production builds of the SDK now also send a copy of every OpenPanel `track` event to Frak's PostHog project, for a trial next to OpenPanel. It uses a plain `fetch` to `e.frak.id` (no `posthog-js`), drops wallet addresses and transaction hashes, sets no cookie, keeps nothing in storage and ties no event to a person profile. A failed request is ignored and never affects the page or OpenPanel.
- Updated dependencies [[`8ddbc4c`](https://github.com/frak-id/wallet/commit/8ddbc4cbd5ca373dc780265cda768f9b9839644f)]:
  - @frak-labs/core-sdk@1.7.3

## 1.6.0

### Minor Changes

- [#499](https://github.com/frak-id/wallet/pull/499) [`6222f37`](https://github.com/frak-id/wallet/commit/6222f37ba7f51210b0823a2e6af252c335c37e9e) Thanks [@srod](https://github.com/srod)! - Components now render with Preact 11. The shared runtime chunk on the CDN is about 0.6 KB smaller gzipped. The custom elements, their attributes and the CDN loader are unchanged.
  
  If you import the Preact components from the npm subpaths (`./ambassador`, `./banner`, `./buttonShare`, `./buttonWallet`, `./openInApp`, `./postPurchase`) and render them inside your own Preact app, that app must be on Preact 11. Two Preact copies on one page break hooks.

### Patch Changes

- [#498](https://github.com/frak-id/wallet/pull/498) [`b298b96`](https://github.com/frak-id/wallet/commit/b298b96a7b51fda4e494f4f1183a6663fd27c842) Thanks [@srod](https://github.com/srod)! - `<frak-ambassador>` keeps its heading sizes when the host theme styles headings through a scoped rule such as Elementor's `.elementor-kit-51 h1`. That rule outranked the component's own, so on such a WordPress site the hero title took the theme's 120px size and ran under the hero photo.

- [#501](https://github.com/frak-id/wallet/pull/501) [`c266695`](https://github.com/frak-id/wallet/commit/c2666952eb9b20c619f0eee057e6ee4900e7b1f7) Thanks [@srod](https://github.com/srod)! - `sdk_init_failed` now sends `reason` as a short code: `config_missing`, `client_unavailable`, `rpc_<code>` when client setup throws a `FrakRpcError`, or the error name for any other error. It used to send the error message, which starts with `[Frak SDK]`, and OpenPanel drops any string that starts with `[` without ending with `]`, so `reason` was never stored.

## 1.5.3

### Patch Changes

- Updated dependencies [[`857e09b`](https://github.com/frak-id/wallet/commit/857e09b3f0272d8c8dae4cf8aa1b202ad1f5132e)]:
  - @frak-labs/core-sdk@1.7.2

## 1.5.2

### Patch Changes

- [#474](https://github.com/frak-id/wallet/pull/474) [`09e05be`](https://github.com/frak-id/wallet/commit/09e05bedbab77ea473d92861851e97943fbb45a2) Thanks [@KONFeature](https://github.com/KONFeature)! - The CDN bootstrap now reports `sdk_init_failed` when `initFrakSdk` fails, for example when `window.FrakSetup.config` is missing. The event was never sent before, because it went through a client that does not exist after a failed init. It is now sent once per failed attempt, with `reason`, `config_missing` and the page `domain`. `trackEvent` accepts any object that carries an `openPanel`.
- Updated dependencies [[`1c9dca4`](https://github.com/frak-id/wallet/commit/1c9dca4aa6467069b71d567cb28070dfd592dec3), [`6735782`](https://github.com/frak-id/wallet/commit/673578255a68148fdf0a9c798625965097f7861e), [`09e05be`](https://github.com/frak-id/wallet/commit/09e05bedbab77ea473d92861851e97943fbb45a2)]:
  - @frak-labs/core-sdk@1.7.1
  - @frak-labs/frame-connector@1.7.1

## 1.5.1

### Patch Changes

- [#431](https://github.com/frak-id/wallet/pull/431) [`f581b22`](https://github.com/frak-id/wallet/commit/f581b223efa12aea9d6cc6954edb8f963ffa67f3) Thanks [@srod](https://github.com/srod)! - `<frak-banner>` text now wraps inside the banner when it holds a word too long for one line, such as an email address or a URL, instead of running past the banner's edge.
- Updated dependencies [[`e1ce4a0`](https://github.com/frak-id/wallet/commit/e1ce4a0b1756e4544a420d900781b0a6de2d7e30), [`0cb4743`](https://github.com/frak-id/wallet/commit/0cb4743932f92b82cb20db6f43d7f05984eac95e)]:
  - @frak-labs/core-sdk@1.7.0
  - @frak-labs/frame-connector@1.7.0

## 1.5.0

### Minor Changes

- [#398](https://github.com/frak-id/wallet/pull/398) [`82c3e61`](https://github.com/frak-id/wallet/commit/82c3e611d25603799c02a35297eaae6c7d4c19e3) Thanks [@KONFeature](https://github.com/KONFeature)! - A visitor with unclaimed rewards and no Frak wallet is now reminded on the merchant site, with the amount, a countdown and a link to the wallet install page.
  
  `@frak-labs/core-sdk` adds the `getRewardSummary` action and the `RewardSummary` / `PendingRewardSummary` types. It reads what this browser's anonymous identity earned at the merchant (pending rewards, deadline, whether a wallet is linked) with a signed request, returns `null` on any failure, and gives up after 5 seconds.
  
  `@frak-labs/components` builds the reminder on it:
  
  - `<frak-reward-reminder>` is a floating pill (bottom-left by default, snoozed for the browser session once dismissed) that expands into a card. The CDN loader mounts it by itself when something is waiting. It is on by default; `rewardReminder.enabled: false` in the SDK config or the dashboard turns it off, and `rewardReminder.position` picks the side. Its card text can be overridden with the `heading`, `description` and `cta` attributes.
  - `<frak-banner>` gains a `pending` mode (`pendingTitle`, `pendingDescription`, `pendingCta`) that replaces the pill while it is on screen.
  - `<frak-ambassador>` shows a "Your rewards" section: a claim prompt above the hero for an unlinked visitor, a recap of what was received and what is on its way for a linked one.
  - `<frak-post-purchase>` offers a Claim button next to Share to a referee whose wallet is not linked.
  
  The summary is cached per browser and refetched after a referral, and after the visitor comes back from a claim link.

### Patch Changes

- Updated dependencies [[`82c3e61`](https://github.com/frak-id/wallet/commit/82c3e611d25603799c02a35297eaae6c7d4c19e3)]:
  - @frak-labs/core-sdk@1.6.0

## 1.4.0

### Minor Changes

- [#371](https://github.com/frak-id/wallet/pull/371) [`23b299b`](https://github.com/frak-id/wallet/commit/23b299b7c37fd9c39e5ba25307cf79145c491e62) Thanks [@srod](https://github.com/srod)! - `<frak-ambassador>` takes its accent colour from the merchant's dashboard setting (`components.ambassador.accentColor`, `#rrggbb`). It outranks the colour sampled from the host theme; a `--frak-amb-accent` the merchant sets in CSS still outranks it. Button text stays white while it reads at 3:1 on the accent and turns black below that, and a light accent on a light page no longer colours the reward figures. Without the setting, nothing changes.

### Patch Changes

- Updated dependencies [[`23b299b`](https://github.com/frak-id/wallet/commit/23b299b7c37fd9c39e5ba25307cf79145c491e62), [`3be24e0`](https://github.com/frak-id/wallet/commit/3be24e0e050d8cb6190b36d308c23bb60dc73afc)]:
  - @frak-labs/core-sdk@1.5.5

## 1.3.4

### Patch Changes

- [#358](https://github.com/frak-id/wallet/pull/358) [`0990bfc`](https://github.com/frak-id/wallet/commit/0990bfc8e36389445a51472d12947f24f3f0ffcb) Thanks [@KONFeature](https://github.com/KONFeature)! - Leaving Instagram's in-app browser on iOS works again. Instagram silently drops `x-safari-https://` since its version 417, so `redirectToExternalBrowser` now uses Instagram's own `instagram://extbrowser/` scheme there (Instagram asks the user to confirm, then opens the default browser). It only works from a user tap. Facebook and Android are unchanged. New export: `isInstagramBrowser`.

- [#358](https://github.com/frak-id/wallet/pull/358) [`02bc412`](https://github.com/frak-id/wallet/commit/02bc41295e5cd1d873d15ec91f669911e7090266) Thanks [@KONFeature](https://github.com/KONFeature)! - Pages where the browser blocks storage (for example Firefox with all cookies blocked) no longer report a false `sdk_iframe_handshake_failed` with reason `asset_push`: blocked storage now simply means there is no backup to restore. When a CSS, i18n or backup push to the wallet really fails, the event now names the `asset` and carries the `error_name` and `error_message`.

- [#358](https://github.com/frak-id/wallet/pull/358) [`d9d53c9`](https://github.com/frak-id/wallet/commit/d9d53c9a588a16068463f5369d89875e7530f007) Thanks [@KONFeature](https://github.com/KONFeature)! - An empty product `utmContent` no longer hides the caller's `utmContent`: `mergeAttribution` now treats it as absent and uses `perCall.utmContent`. `FrakContextManager.update` now returns `null` for a URL that is not `http:` or `https:` (for example `myapp://…` or `ftp://…`) instead of adding `fCtx` to it, so a share link never opens another app. `FrakContextManager.replaceUrl` is unaffected and still rewrites a `capacitor://` or `file://` page. New `@frak-labs/core-sdk/context/sharing-links-fixtures` export: the share-link and `fCtx` corpus the native SDKs assert against.
- Updated dependencies [[`0990bfc`](https://github.com/frak-id/wallet/commit/0990bfc8e36389445a51472d12947f24f3f0ffcb), [`02bc412`](https://github.com/frak-id/wallet/commit/02bc41295e5cd1d873d15ec91f669911e7090266), [`d9d53c9`](https://github.com/frak-id/wallet/commit/d9d53c9a588a16068463f5369d89875e7530f007)]:
  - @frak-labs/core-sdk@1.5.4

## 1.3.3

### Patch Changes

- Updated dependencies [[`5acdddd`](https://github.com/frak-id/wallet/commit/5acddddadfd836d3bf77c0a5070f0e79471149f6)]:
  - @frak-labs/core-sdk@1.5.3

## 1.3.2

### Patch Changes

- [#336](https://github.com/frak-id/wallet/pull/336) [`4724991`](https://github.com/frak-id/wallet/commit/472499121b34a5e5717c344305dfddefa13664ce) Thanks [@srod](https://github.com/srod)! - Published through npm trusted publishing, with a provenance attestation.
- Updated dependencies [[`4724991`](https://github.com/frak-id/wallet/commit/472499121b34a5e5717c344305dfddefa13664ce)]:
  - @frak-labs/frame-connector@1.5.2
  - @frak-labs/core-sdk@1.5.2

## 1.3.1

### Patch Changes

- [#329](https://github.com/frak-id/wallet/pull/329) [`52b9922`](https://github.com/frak-id/wallet/commit/52b9922f55e2e00553bea6c85197923cae4a63db) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-ambassador>` stays readable on dark and unusual themes: when the sampled (or default) accent would vanish into the page, its buttons and figures take the page's text colour instead, and on a dark page the hero reward card turns dark so its caption shows. It also follows the theme's heading font and letter case, ignores Shopify's country picker when looking for the brand button, and no longer shrinks its title to body size on themes whose bare `h1` is unstyled.

- [#329](https://github.com/frak-id/wallet/pull/329) [`d4ddc80`](https://github.com/frak-id/wallet/commit/d4ddc806f331663c96a5469147225ee0b8f912c9) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-ambassador>` draws its install QR code at low error correction. The code is rendered crisp on screen with nothing overlaid, so the default 15% recovery was wasted modules: with the shorter install link, the grid drops from 61×61 to 57×57 (69×69 before both changes), which is easier to scan at the same 200px.

- [#329](https://github.com/frak-id/wallet/pull/329) [`52b9922`](https://github.com/frak-id/wallet/commit/52b9922f55e2e00553bea6c85197923cae4a63db) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-ambassador>` takes its heading style from hidden reference headings when the host page provides them (`<div hidden data-frak-amb-ref>`), ahead of any other heading on the page. A page with no theme heading of its own, such as the Shopify ambassador page, now matches the shop's title style instead of borrowing a footer or newsletter heading.

- [#329](https://github.com/frak-id/wallet/pull/329) [`b8a8802`](https://github.com/frak-id/wallet/commit/b8a8802c7b15dd0e8d8598c306022a746e607a03) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-ambassador>` aligns its text to the start instead of inheriting the host page's alignment. Placed in a CMS page whose body is justified (PrestaShop's Classic theme), its headings and cards rendered with stretched word gaps.

- [#329](https://github.com/frak-id/wallet/pull/329) [`b270162`](https://github.com/frak-id/wallet/commit/b2701622966a3e76540b37c87da70a208cfed23a) Thanks [@KONFeature](https://github.com/KONFeature)! - `setupClient` reads the visitor's cached merchant config before it creates the wallet iframe, instead of once the iframe has loaded. On a return visit, `<frak-ambassador>` paints the merchant's dashboard text and photo straight away rather than swapping them in over the built-in copy, and the banner and buttons no longer wait for the iframe before they appear (they stay disabled until the client connects).

- [#329](https://github.com/frak-id/wallet/pull/329) [`72085d4`](https://github.com/frak-id/wallet/commit/72085d402b0079412318de8a2fe8357aae717822) Thanks [@KONFeature](https://github.com/KONFeature)! - Component styles are now vendor-prefixed for the SDK's browser floor (Safari 15.4). `<frak-banner>` in in-app browser mode keeps its backdrop blur on iOS 15.4–17, where only `-webkit-backdrop-filter` is supported.
- Updated dependencies [[`b270162`](https://github.com/frak-id/wallet/commit/b2701622966a3e76540b37c87da70a208cfed23a), [`ce9ef54`](https://github.com/frak-id/wallet/commit/ce9ef54b6629f14d2c8a72afc97225b600f68d00)]:
  - @frak-labs/core-sdk@1.5.1

## 1.3.0

### Minor Changes

- [#321](https://github.com/frak-id/wallet/pull/321) [`2020de0`](https://github.com/frak-id/wallet/commit/2020de05c5e4b5548f17c41df121b1febb45cfe4) Thanks [@srod](https://github.com/srod)! - Add `<frak-ambassador>`, a full-page referral landing a merchant places on a page they own, and `getInstallUrl`, the attributed wallet install link it hands off to.
  
  `<frak-ambassador>` renders in Light DOM, full width, with no wallet session required: a hero, the referral reward, a three-step explainer, a two-sided "your friends win too" region, a referral block with one Share button, the official App Store and Google Play badges in the page's language (with a QR code of the same install link on screens from 768px), and an FAQ. Everything that promises the friend a benefit (the two-sided region, the hero pill, and one FAQ answer) renders only when the campaign rewards the friend; otherwise that answer switches to perk-free wording. Copy ships in English and French and follows the merchant's language. Every string and image can be overridden by attribute, except the perk-free version of that FAQ answer. The hero photo, headline and intro, reward wording, button labels and FAQ also read the merchant's settings from the Frak business dashboard, below attributes and above the built-in copy; without a chosen photo the hero uses the merchant's Explorer main image. Either kind of override that uses `{REWARD}` gives way to the default wording while no fixed amount resolves. Every visitor sees the same page; only the campaign's rewards change what it says. When no fixed reward resolves, the page falls back to reward-free wording instead of hiding. The share buttons open the wallet sharing page, and both store badges link to the wallet `/install` page. The CDN loader fetches the component as its own chunk (about 28 kB gzipped) only on pages that place it, and the QR encoder as a further chunk (about 6 kB) only on wide screens; on npm it is `@frak-labs/components/ambassador`.
  
  Theming: the twenty-two `--frak-amb-*` custom properties are the supported surface, and the `frak-ambassador__*` classes are best-effort. On mount the component reads the host page's primary button, headings and card radius, and fills only the properties the merchant did not set. When the page offers no reliable signal it writes nothing and the shipped defaults show; a page dedicated to the program rarely has a brand button to read, so merchants should set `--frak-amb-accent` themselves. A sampled button colour too light to read as text still fills the buttons, while the reward figures take the page's text colour. The store badges keep their official colours against host stylesheet resets.
  
  `getInstallUrl({ merchantId?, checkoutToken? })`, in `@frak-labs/core-sdk/actions`, returns `<wallet>/install?m=<merchantId>&a=<anonymous id>#p=<frak-install-v1 proof>`. The proof rides in the fragment, so it never reaches a server log. `a=` is kept when no proof can be signed, because the Play Store referrer is built from it alone. A `checkoutToken` rides in the query for post-purchase pages, where the install-code mint accepts it without a proof. Without a `merchantId` it uses the one the SDK config resolves, as `trackPurchaseStatus` does, and returns `undefined` when none resolves.

### Patch Changes

- [#321](https://github.com/frak-id/wallet/pull/321) [`e3b0155`](https://github.com/frak-id/wallet/commit/e3b015565fe1fc09e11c64697b165b33234274b6) Thanks [@srod](https://github.com/srod)! - Dash-case attributes now reach every component, and a failed sharing page no longer rejects on the merchant's page.
  
  HTML lowercases attribute names, but components observed their camelCase prop names, so `setAttribute("customer-id", ...)` on an element that had already upgraded was silently dropped, although the README documents that form. Components now observe the dash-case form as well. An attribute that sat inert on a page before this release now takes effect.
  
  The components that open the wallet sharing page do so from a click without awaiting it, so a failed `frak_displaySharingPage` surfaced as an unhandled rejection on the merchant's page. It is now logged to the console instead.

- [#323](https://github.com/frak-id/wallet/pull/323) [`3577d7f`](https://github.com/frak-id/wallet/commit/3577d7f5ca6218cfcfcd67a3195556cc40c4d608) Thanks [@KONFeature](https://github.com/KONFeature)! - The sharing page now reports which component opened it, and `<frak-ambassador>` reports an impression.
  
  `displaySharingPage` accepts an optional `metadata.entryPoint` (`"share_button" | "post_purchase" | "ambassador" | "auto_open"`), exported as `SharingPageEntryPoint`. It is analytics only: the listener reports it as `entry_point` on `sharing_page_opened` and `sharing_page_viewed`. The share and wallet buttons, the post-purchase card, the ambassador page and the `?frakAction=share` auto-open each set their own value. A direct `displaySharingPage` call that omits it reports none.
  
  `<frak-ambassador>` emits `ambassador_impression` once per mount, after the client is ready and the backend config has resolved. A merchant that turns out to be `hidden` is never counted.
- Updated dependencies [[`2020de0`](https://github.com/frak-id/wallet/commit/2020de05c5e4b5548f17c41df121b1febb45cfe4), [`3577d7f`](https://github.com/frak-id/wallet/commit/3577d7f5ca6218cfcfcd67a3195556cc40c4d608)]:
  - @frak-labs/core-sdk@1.5.0

## 1.2.4

### Patch Changes

- [#314](https://github.com/frak-id/wallet/pull/314) [`3f53a60`](https://github.com/frak-id/wallet/commit/3f53a6055513ed1270faab90c20569130c41a603) Thanks [@KONFeature](https://github.com/KONFeature)! - Pin the CDN shim to the exact version it was built from.

  `cdn/components.js` — the file every merchant page loads — dynamically imported `@latest/cdn/loader.js?v=<timestamp>` at runtime. jsDelivr serves floating tags with a 7-day browser cache, so a returning visitor could keep an old shim for up to a week after a release. That stale `loader.js` then requests its hashed chunks under `@latest`, which by then resolves to the new release — where those chunk names no longer exist — so the import 404s on the merchant's page.

  The shim now imports `@<published version>/cdn/loader.js`, with no query string. Every file downstream of it is now an exact, immutable jsDelivr URL, so a cached shim always resolves a loader and chunk set that actually shipped together. No integrator-facing change: the merchant snippet and CDN URL are unchanged.

## 1.2.3

### Patch Changes

- Updated dependencies [[`ddb7798`](https://github.com/frak-id/wallet/commit/ddb7798108c006bd7d5d655ab519b3f918c0c3b8), [`db0cca3`](https://github.com/frak-id/wallet/commit/db0cca3545d45518f3721416148f64ebc3f840e8)]:
  - @frak-labs/core-sdk@1.4.2

## 1.2.2

### Patch Changes

- [#310](https://github.com/frak-id/wallet/pull/310) [`90036f6`](https://github.com/frak-id/wallet/commit/90036f6a7e05fc3e0ada7703180d13e9aecf8d9e) Thanks [@srod](https://github.com/srod)! - Inject merchant component CSS on pages where no element carries a `placement`.

  `useLightDomStyles` gated injection on `placementId` being present, so a page whose buttons all omit the attribute got no `<style>` at all. The gate was per element but the global tier emits a page-global selector (`frak-button-share .button`), so one placement-carrying button already styled every button on its page — the real gap was per page, not per button. Shopify was the uncovered integration: `referral_button.liquid` emits no `placement`, so nothing triggered injection.

  Injection now only requires the CSS itself, keyed by the empty string when there is no placement. Merchants who never saved style values are unaffected: the backend omits `css` when there is no stored `rawCss`, so the hook still returns early and the storefront theme keeps winning.

## 1.2.1

### Patch Changes

- [#304](https://github.com/frak-id/wallet/pull/304) [`6380588`](https://github.com/frak-id/wallet/commit/6380588a1abd3f649049ef54d2cfe52e0f163a15) Thanks [@srod](https://github.com/srod)! - Make the package installable from npm.

  `@frak-labs/design-system` was listed as a runtime dependency, but it is a private workspace package that is never published — every release since 1.0.13 shipped a manifest pointing at a registry entry that does not exist, so `npm install @frak-labs/components` failed on resolution. The build already inlines design-system into `dist/`, so the entry declared a dependency the bundle does not have. It is now a devDependency, which the publish step strips.

- [#308](https://github.com/frak-id/wallet/pull/308) [`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63) Thanks [@KONFeature](https://github.com/KONFeature)! - Close the two gaps in sharing entry-point coverage.

  `share_button_impression` is new, and fires from both `<frak-button-share>` and `<frak-button-wallet>`. Both tags already reported `share_button_clicked`, so instrumenting only one of them would have produced a click-through rate above 100%. Payload matches `share_button_clicked` (`placement`, `target_interaction`, `has_reward`) so the two divide cleanly, and it fires once per mount — `reward` is deliberately outside the effect's dependencies, since its async arrival would otherwise bill a second impression for one render.

  `sharing_page_auto_opened` is new and covers `?frakAction=share`, which opened the sharing page while emitting nothing at all. A `sharing_page_opened` originating from an emailed link was indistinguishable from one caused by a click. It carries `placement`, `has_link` and `has_products`, and fires ahead of the open so the sequence reads the same way a click does.

  Every sharing entry point now reports exactly one trigger event, so their relative volumes are directly comparable.

- Updated dependencies [[`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63), [`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63)]:
  - @frak-labs/core-sdk@1.4.1

## 1.2.0

### Minor Changes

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

- [#294](https://github.com/frak-id/wallet/pull/294) [`2d6912c`](https://github.com/frak-id/wallet/commit/2d6912ce8fbca937ed058ce957870bc77a6e8f98) Thanks [@srod](https://github.com/srod)! - Keep sku-only products in the sharing payload, and stop a malformed share URL from unmounting the listener.

  `SharingPageProduct.title` becomes optional, and `sanitizeSharingProducts` keeps an entry that carries only scope fields. A `<frak-button-share products='[{"sku":"SHOE-42"}]'>` previously lost its product context entirely — `normalizeSharingProduct` dropped any entry without a title — while the byte-identical attribute on `<frak-banner>`, which goes through `sanitizeProductDetailsList`, kept it. Since every share CTA now routes `products` to the sharing page, that drop also cost the scope on sharing-page reward ranking. A title is a display concern; a sku is a matching one, so the two no longer travel together: the full array reaches reward selection while only titled entries draw a product card.

  `FrakContextManager.parse` and `update` now return `null`, and `remove` returns its input unchanged, when handed a URL the platform cannot parse. `update`'s doc comment already promised null-on-failure and did not deliver: `new URL("shop.example.com")` throws `TypeError: Invalid URL`, and `<frak-post-purchase>` derives its share base from a bare host, so the throw landed in a render-phase `useMemo` inside a listener tree that has no ErrorBoundary — blanking the whole Frak iframe on the primary post-purchase CTA rather than just the overlay. `<frak-post-purchase>` also normalises a bare host to `https://` before sharing, and degrades to no link when the value cannot be salvaged.

  `minor` on `core-sdk`: `title` moving from required to optional is source-compatible for a caller _writing_ a product, but a consumer _reading_ `product.title` as a non-optional `string` now gets `string | undefined` and must handle it — a type-level break for anyone who did that, so it is not a patch. `patch` on `components`: no exported signature changes, only the link resolution behind `<frak-post-purchase>`.

- Updated dependencies [[`2d6912c`](https://github.com/frak-id/wallet/commit/2d6912ce8fbca937ed058ce957870bc77a6e8f98), [`ee02d5b`](https://github.com/frak-id/wallet/commit/ee02d5bdb51e3eb141e290aa5114acb3a5e9c0d1), [`2b5f2cc`](https://github.com/frak-id/wallet/commit/2b5f2cc5892267400e13fd039887332891675455), [`ce242a0`](https://github.com/frak-id/wallet/commit/ce242a0a094230bc23fcfa377793b2b924ac913e), [`c42f254`](https://github.com/frak-id/wallet/commit/c42f2540e42e5c776e04f83ccdcb19b1c389887f)]:
  - @frak-labs/core-sdk@1.4.0

## 1.1.0

### Minor Changes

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

### Patch Changes

- [#287](https://github.com/frak-id/wallet/pull/287) [`85edcc6`](https://github.com/frak-id/wallet/commit/85edcc6e58daf2cb9208ab0608fc7fd81077fb82) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix every web component silently rendering nothing when loaded via the CDN bundle.

  `sideEffects: false` in the package manifest was a lie: each `src/components/*/index.ts` exists _only_ for its `registerWebComponent()` call, and `loader.ts` imports those modules purely for that side effect. Rolldown took the manifest at its word and dropped the call from all five `cdn/*` component chunks, so `customElements.define` never ran. The elements stayed `:not(:defined)`, which the loader's own FOUCE rule hides with `display: none !important` — so the components were absent rather than visibly broken.

  Scope: the CDN bundle only, which is the documented merchant integration path (`cdn/loader.js`). The NPM `dist/` output was never affected — each component is its own Rolldown entrypoint there, and an entrypoint's side effects are never shaken — which is why `example/vanilla-js` (importing `dist/*.js` directly) kept working throughout.

  `sideEffects` is now an allowlist. The `**/components/*/index.ts`, `**/bootstrap/loader.ts` and `**/components.ts` entries are what fix this build; the `./dist/*.js` entries protect _downstream_ bundlers, which resolve `@frak-labs/components/buttonShare` to `./dist/buttonShare.js` and match `sideEffects` against that path — they were never needed for our own output.

  A `writeBundle` guard (`assertComponentRegistrations` in `tsdown.config.ts`) now fails the build when a component's registration is missing from the emitted chunks, so this cannot regress silently. No unit test can cover it: the suite runs against `src`, where the side effect is always intact.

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

- Updated dependencies [[`e3976ce`](https://github.com/frak-id/wallet/commit/e3976ce2b9af1f1f7a13e9999d63032a748e5d77), [`47c25a0`](https://github.com/frak-id/wallet/commit/47c25a069fa524e692b0eec6fe71265cd92b01d1), [`a8cd523`](https://github.com/frak-id/wallet/commit/a8cd5239d5ccb5dd81568ff036bb40bbd4ef6f1a), [`d35e17b`](https://github.com/frak-id/wallet/commit/d35e17be398f74793f643f2ff7cc73b8a2c0df39), [`833c5a2`](https://github.com/frak-id/wallet/commit/833c5a23d1cf6f8e2390693faca691de181cce4e), [`26c3402`](https://github.com/frak-id/wallet/commit/26c34023a0acbcc507827f185a63130ecb748935)]:
  - @frak-labs/core-sdk@1.3.0
  - @frak-labs/frame-connector@1.3.0

## 1.0.13

### Patch Changes

- [#270](https://github.com/frak-id/wallet/pull/270) [`f08dae9`](https://github.com/frak-id/wallet/commit/f08dae9e4b03bf4d4cf9240f099eb6dd8fbc6cc7) Thanks [@KONFeature](https://github.com/KONFeature)! - Align the Web Components' built-in i18n default copy with the dashboard's first wording preset, and detect the page's declared language.

  - Built-in `buttonShare` / `banner` reward-title defaults now match the dashboard's first preset copy (en + fr).
  - New `detectPageLanguage()` util reads `<html lang>` before falling back to the browser language. Language now resolves as `metadata.lang`/config `lang` → `<html lang>` → browser → `en`, so a page authored in a given language renders matching SDK copy even when the visitor's browser is set to another language.

- Updated dependencies [[`f08dae9`](https://github.com/frak-id/wallet/commit/f08dae9e4b03bf4d4cf9240f099eb6dd8fbc6cc7)]:
  - @frak-labs/core-sdk@1.2.1

## 1.0.12

### Patch Changes

- Updated dependencies [[`9afaea3`](https://github.com/frak-id/wallet/commit/9afaea317fa7e2453c918b66d55e02dd611acbd9)]:
  - @frak-labs/core-sdk@1.2.0

## 1.0.11

### Patch Changes

- [#253](https://github.com/frak-id/wallet/pull/253) [`9cda98b`](https://github.com/frak-id/wallet/commit/9cda98ba7815d4e7a29b11c5997671b25e5a1fbb) Thanks [@KONFeature](https://github.com/KONFeature)! - 🎁 Let merchants replace the built-in gift icon on the post-purchase card and the referral banner with a custom illustration. The image is now read from the resolved SDK config (`components.postPurchase.imageUrl` / `components.banner.imageUrl`), so a dashboard-configured icon applies automatically; an explicit `imageUrl` prop still takes precedence, and both fall back to the default gift icon when unset.

- [#253](https://github.com/frak-id/wallet/pull/253) [`0a30663`](https://github.com/frak-id/wallet/commit/0a306634448aca97fde2f7f3f664abaee9a372c3) Thanks [@KONFeature](https://github.com/KONFeature)! - 🌐 Ship bilingual (en/fr) built-in default copy for the Web Components. Button text, post-purchase card copy, banner copy and aria-labels now follow the resolved language instead of always rendering English. The language is resolved with this precedence: the merchant's saved dashboard config language (`sdkConfig.lang`) → the integration's `metadata.lang` → the visitor's browser language → `en`. Resolution is a dependency-free object lookup keyed by language, so the CDN bundle stays light (no i18next runtime). Merchant attribute and backend-config overrides keep precedence over the built-in defaults.

- [#253](https://github.com/frak-id/wallet/pull/253) [`1b323a2`](https://github.com/frak-id/wallet/commit/1b323a2f1915d0cff8e4a52722e82cd2412ee20d) Thanks [@KONFeature](https://github.com/KONFeature)! - 🎯 Add `selectBestReward()` to expose the selected reward's `payoutType`, minimum purchase amount and lockup duration alongside its formatted string, so surfaces can adapt their display per reward type. Web Components now treat percentage-based rewards as "no reward": the `{REWARD}` placeholder is stripped (or the no-reward fallback is used) since a percentage carries no concrete amount to advertise.

- [#253](https://github.com/frak-id/wallet/pull/253) [`461237d`](https://github.com/frak-id/wallet/commit/461237daa253de89074cf475cbff7e415dec7ab7) Thanks [@KONFeature](https://github.com/KONFeature)! - 🐛 Fix `{REWARD}` placeholder handling in SDK copy. `applyRewardPlaceholder` now replaces every `{REWARD}` occurrence (not just the first), and the in-app banner strips the token instead of rendering it literally (in-app mode never resolves a reward).

- Updated dependencies [[`9cda98b`](https://github.com/frak-id/wallet/commit/9cda98ba7815d4e7a29b11c5997671b25e5a1fbb), [`1b323a2`](https://github.com/frak-id/wallet/commit/1b323a2f1915d0cff8e4a52722e82cd2412ee20d), [`461237d`](https://github.com/frak-id/wallet/commit/461237daa253de89074cf475cbff7e415dec7ab7)]:
  - @frak-labs/core-sdk@1.1.6

## 1.0.10

### Patch Changes

- [#247](https://github.com/frak-id/wallet/pull/247) [`51c75cc`](https://github.com/frak-id/wallet/commit/51c75ccb58e021af89f3d06006b318f511ffc2c2) Thanks [@KONFeature](https://github.com/KONFeature)! - ⚡ Dynamically build the listener iframe `#preload=…` hash from the Frak components actually mounted on the page. Pages without any `frak-*` element skip the preload hint entirely; pages with one or more components push `preload=sharing`. `createIframe` now honours `config.preload` so any `setupClient` consumer benefits from the same behaviour.

- [#247](https://github.com/frak-id/wallet/pull/247) [`1c1dbef`](https://github.com/frak-id/wallet/commit/1c1dbef12076e3f7482b8282f35635127e58139d) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix `post_purchase_impression` never firing for `<frak-post-purchase>` when it mounts before the Frak client is ready (e.g. preview mode in the vanilla-js example). The impression effect previously ran against an undefined client — a silent no-op that still flipped the "already tracked" ref, suppressing the real event once the client became ready. The effect now gates on client readiness for every path. Restores the `share_cta_seen` website funnel step, which is sourced exclusively from `post_purchase_impression`.

- Updated dependencies [[`51c75cc`](https://github.com/frak-id/wallet/commit/51c75ccb58e021af89f3d06006b318f511ffc2c2), [`fa88de8`](https://github.com/frak-id/wallet/commit/fa88de8c22db74b58506f503dbd0f6255c1ba25f)]:
  - @frak-labs/core-sdk@1.1.5

## 1.0.9

### Patch Changes

- [#234](https://github.com/frak-id/wallet/pull/234) [`9a1798c`](https://github.com/frak-id/wallet/commit/9a1798cfe397f0b6b4dc4049f5d8bab0587cc4d7) Thanks [@KONFeature](https://github.com/KONFeature)! - 🐛 fix: match UI-triggering query-param keys case-insensitively, so links whose case is mangled in transit (email tools / browsers that lowercase URLs) still work.

  - `@frak-labs/components`: `?frakAction=share` now resolves regardless of case on both the key and the `share` value (`?FrakAction=Share`, `?frakaction=share`, …). The companion `link` / `placement` / `products` params are read and stripped case-insensitively too.
  - `@frak-labs/core-sdk`: `FrakContextManager` reads, updates and removes the `fCtx` referral key case-insensitively (`fctx`, `FCTX`, …); an exact-case key still wins when both variants are present. The encoded value is untouched — a base64url payload lowercased in transit remains unrecoverable, so this only covers key-casing.
  - New shared helpers `getQueryParamCaseInsensitive` / `deleteQueryParamCaseInsensitive` are exported from `@frak-labs/core-sdk` and back the matching above, keeping a single source of truth across the SDK packages.

- Updated dependencies [[`9a1798c`](https://github.com/frak-id/wallet/commit/9a1798cfe397f0b6b4dc4049f5d8bab0587cc4d7)]:
  - @frak-labs/core-sdk@1.1.4

## 1.0.8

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

- Updated dependencies [[`fc984f3`](https://github.com/frak-id/wallet/commit/fc984f3d16f6f2757983ad7bc6e0337ec509422a)]:
  - @frak-labs/core-sdk@1.1.3

## 1.0.7

### Patch Changes

- Updated dependencies [[`2a4c95e`](https://github.com/frak-id/wallet/commit/2a4c95ee770b4eb48cd04c4a434f817643cc8c7a)]:
  - @frak-labs/core-sdk@1.1.2

## 1.0.6

### Patch Changes

- [#215](https://github.com/frak-id/wallet/pull/215) [`c233c99`](https://github.com/frak-id/wallet/commit/c233c9959a0a4448bfd665e8271b1f570071a214) Thanks [@KONFeature](https://github.com/KONFeature)! - ✨ feat: `?frakAction=share` now auto-opens the full-page sharing UI instead of the legacy embedded-wallet modal, and accepts two extra query params so email tools (Klaviyo, Omnisend, Customer.io …) can deep-link straight into a contextualised share.

  - `link` — overrides the URL the sharing page generates outbound shares for. Falls back to the merchant domain when omitted (mirrors `displaySharingPage({ link })`).
  - `products` — base64url-encoded `compressJsonToB64` payload of `SharingPageProduct[]`. Surfaces the items the customer just bought as product cards on the sharing page (post-purchase email flow). Malformed / tampered payloads degrade gracefully to "no products".
  - `placement` — scopes backend-driven CSS / config to a specific placement, same as the prop on the components.

  Internals: the `coerceProductCandidates` / `normalizeProductCandidate` sanitisers previously colocated with `<frak-post-purchase>` move to `@/utils/sharingPageProducts` and are reused by both surfaces, so every untrusted product payload is normalised through the same `http(s)://`-only URL gate before reaching `new URL(...)` downstream.

- Updated dependencies [[`2df08c0`](https://github.com/frak-id/wallet/commit/2df08c0286f5850b1fddf7a3250e89e4c05ee61a)]:
  - @frak-labs/core-sdk@1.1.1

## 1.0.5

### Patch Changes

- [#201](https://github.com/frak-id/wallet/pull/201) [`bc404c3`](https://github.com/frak-id/wallet/commit/bc404c34de4a12446874860c28bca2dc2392614b) Thanks [@KONFeature](https://github.com/KONFeature)! - 🩹 fix: `<frak-banner>` no longer auto-switches to its in-app browser redirect mode by default. A new opt-in prop `allowInappRedirect` (HTML attribute `allow-inapp-redirect="true"`) gates that behaviour, defaulting to `false`.

  The redirect-out-of-embed flow was originally a workaround for WebAuthn / passkey APIs being unavailable inside Instagram / Facebook WebViews. With the anonymous-id flow now covering referral tracking, arrival attribution, purchase webhooks and `sendInteraction` without a passkey, that prompt fires unnecessarily on most placements. Merchants who actually drive users into a WebAuthn-bound action (login, SIWE authenticate, sendTransaction) can re-enable it explicitly via `<frak-banner allow-inapp-redirect="true">`.

  The underlying merge-token (`?fmt=`) plumbing in `core-sdk` / `apps/listener` is unchanged — only the auto-trigger on the merchant-side `<frak-banner>` component is now opt-in.

## 1.0.4

### Patch Changes

- [#183](https://github.com/frak-id/wallet/pull/183) [`22344f0`](https://github.com/frak-id/wallet/commit/22344f072f9931da944152221b12f6fdcf55ee1f) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-banner>` and `<frak-post-purchase>`: add an optional `imageUrl` prop to override the gift icon displayed on the left of each component. When omitted, the built-in `GiftIcon` keeps rendering as before, so the change is fully backwards-compatible. The custom image is rendered into a fixed-size slot (40×40 for the banner, 80×80 for the post-purchase card) with `overflow: hidden` and `object-fit: contain`, so over- or undersized assets stay visually contained without breaking the surrounding layout. Exposed both as a JS property (`el.imageUrl = "..."`) and as a kebab-case HTML attribute (`<frak-banner image-url="...">` / `<frak-post-purchase image-url="...">`) so server-rendered surfaces (WordPress / Magento / Shopify Liquid) can set it without JavaScript.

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

- Updated dependencies [[`4d6e2ae`](https://github.com/frak-id/wallet/commit/4d6e2ae7f819eb226169f3c938e4d07607db9f50), [`b1ac0d2`](https://github.com/frak-id/wallet/commit/b1ac0d207b225cc462b290a4c68b02b06600adac), [`9ddf96b`](https://github.com/frak-id/wallet/commit/9ddf96b22b9c310c4c779b63c4088254e973344d), [`ec55f4a`](https://github.com/frak-id/wallet/commit/ec55f4a700d8169da58e24bf0dff68c082fa6994), [`ec55f4a`](https://github.com/frak-id/wallet/commit/ec55f4a700d8169da58e24bf0dff68c082fa6994)]:
  - @frak-labs/core-sdk@1.1.0

## 1.0.3

### Patch Changes

- [#159](https://github.com/frak-id/wallet/pull/159) [`3174fc2`](https://github.com/frak-id/wallet/commit/3174fc2544c5d959fc75976b435d591a0e5f228d) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix `<frak-post-purchase>` CTA button not rendering — pull the design-system reset CSS into the component's injected stylesheet by composing `element.button` into the `cta` style. Without it, the browser's native `<button>` rendering overrode the pill styles.

- [#159](https://github.com/frak-id/wallet/pull/159) [`9ddbee4`](https://github.com/frak-id/wallet/commit/9ddbee4a7279beb11532fb6fdaa459db7789d12c) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-post-purchase>`: forward an optional `products` array to the full-page sharing UI so referrers see cards for the items they just bought instead of only a generic share screen. Accepts either a `SharingPageProduct[]` (set imperatively, `el.products = [...]`) or a JSON-stringified array (set as an HTML attribute by server-rendered surfaces such as the WordPress / Magento plugins). Each entry is sanitised on the SDK boundary — `title` is required, and `imageUrl` / `link` are kept only when they parse as `http(s)://` URLs — so a malformed `link` cannot crash the listener-side `new URL(...)` call and a `javascript:` URL cannot reach `imageUrl` / `link` consumers downstream.

  Internally, the share CTA now opens via `displaySharingPage` (the full-page sharing flow) instead of `modalBuilder().sharing()` (the modal flow). The full-page surface is the only one that renders product cards; this is also why the modal-flow share keeps working unchanged for `<frak-button-share>`. The `openSharingPage` helper grew an optional third `options?: { link?, products? }` argument so callers can opt in without touching the existing `(targetInteraction, placement)` signature.

- [#159](https://github.com/frak-id/wallet/pull/159) [`eccf0f1`](https://github.com/frak-id/wallet/commit/eccf0f1fd511d71c29fc81c22ccd976820b0d359) Thanks [@KONFeature](https://github.com/KONFeature)! - `<frak-button-share>`: route every share click through the full-page sharing UI (`displaySharingPage`) instead of maintaining a parallel modal-flow path. The internal `useShareModal` hook (along with the `ErrorMessage` UI it powered and the `useCopyToClipboard` helper that supported it) is removed; the `clickAction` prop's TypeScript union no longer accepts `"share-modal"`. Existing merchant configs / legacy stored values that still emit `clickAction="share-modal"` keep working — the runtime branch falls through to `openSharingPage` so the share still opens, just on the full-page surface that already supports product cards. Callers wanting the embedded-wallet modal continue to set `clickAction="embedded-wallet"`; that path is untouched.

  `openSharingPage`: `metadata` is now only emitted when `targetInteraction` is set, mirroring the conditional spread used for `link` and `products` so the helper never sends an empty `metadata: {}` payload.

  `<frak-post-purchase>`: collapse the previous `useCallback(handleShare)` + inline `onClick` arrow (which defeated memoisation) into a single memoised `handleClick` so the click-tracking + `openSharingPage` call live in one named, stable-reference callback.

## 1.0.2

### Patch Changes

- Updated dependencies [[`33c2534`](https://github.com/frak-id/wallet/commit/33c2534b06b781a1d0c975b8ab400e9497eeac51)]:
  - @frak-labs/core-sdk@1.0.2

## 1.0.1

### Patch Changes

- [#147](https://github.com/frak-id/wallet/pull/147) [`b56cb99`](https://github.com/frak-id/wallet/commit/b56cb990326841f65602b80c9402959c0293ff57) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix `<frak-banner>` rendering unstyled in in-app browser mode. The InAppBanner vanilla-extract styles (`inAppBanner_container`, `inAppBanner_cta`, `inAppBanner_closeButton`, etc.) were compiled but never aggregated into the `cssSource` string injected by `useLightDomStyles`, because `Banner.css.ts` did not reference `inAppBanner.css.ts` in its vanilla-extract dependency graph. Added a side-effect import of `@frak-labs/design-system/styles/inAppBanner` so the plugin now bundles the missing CSS into the banner's runtime-injected `<style>` tag.

- [#145](https://github.com/frak-id/wallet/pull/145) [`e8786d1`](https://github.com/frak-id/wallet/commit/e8786d1ddfabd5354617d7049a65084ede5b4b3a) Thanks [@KONFeature](https://github.com/KONFeature)! - Drop console.log during build

- [#147](https://github.com/frak-id/wallet/pull/147) [`dbd69f1`](https://github.com/frak-id/wallet/commit/dbd69f1a1f3f66763700add70ee5c26db7be6df7) Thanks [@KONFeature](https://github.com/KONFeature)! - Add `preview` attribute to `<frak-button-share>` and `<frak-post-purchase>` (symmetric with `<frak-banner>`). When set, skips the client-ready / RPC gates and no-ops the click handler so theme/block editors (Shopify, WordPress) can render the real web components without a configured Frak client. `<frak-post-purchase>` also gains a `preview-variant` attribute (`"referrer" | "referee"`, defaults to `"referrer"`) to pick which variant is displayed.

- [#147](https://github.com/frak-id/wallet/pull/147) [`3fb1915`](https://github.com/frak-id/wallet/commit/3fb1915a0d5d4fcd92af196afb3332f5814c87dc) Thanks [@KONFeature](https://github.com/KONFeature)! - Review SDK analytics events against business KPIs. Removed events that don't map to dashboarded metrics (`wallet_button_clicked`, `share_error_debug_copied`, `modal_step_completed`, `install_code_success_modal_viewed`, `sharing_link_generated`, `user_referred_error`, `sdk_iframe_heartbeat_timeout`, `onboarding_keypass_opened`, `onboarding_step_advanced`) and trimmed bloated payloads (e.g. `debug_info` from `share_modal_error`). Consolidated redundant events into outcome-based terminal events: `banner_resolved { outcome }` (replaces `banner_clicked` + `banner_dismissed`) and `notification_opt_in_resolved { outcome }` (5 events → 1). Added coverage for gaps: `sharing_link_shared` / `sharing_link_copied` with unified `source` across all 5 entry points, auto-tracked `wallet_modal_opened` / `wallet_modal_closed`, `inapp_redirect` as an identity-merge source, and `sdk_init_failed` for CDN bootstrap failures. Full reference in `docs/openpanel-events.md`.

- Updated dependencies [[`6e64da9`](https://github.com/frak-id/wallet/commit/6e64da91da66c4b6e02b430005c908eecf2e42aa), [`d55d777`](https://github.com/frak-id/wallet/commit/d55d777f2713c57d8f95fb35ade13fcd7b018ed9), [`799b5c9`](https://github.com/frak-id/wallet/commit/799b5c91e6cfd4453d6daf8db826c8a2e9dc2910), [`e8786d1`](https://github.com/frak-id/wallet/commit/e8786d1ddfabd5354617d7049a65084ede5b4b3a), [`3fb1915`](https://github.com/frak-id/wallet/commit/3fb1915a0d5d4fcd92af196afb3332f5814c87dc)]:
  - @frak-labs/core-sdk@1.0.1

## 1.0.0

### Major Changes

- [#143](https://github.com/frak-id/wallet/pull/143) [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822) Thanks [@KONFeature](https://github.com/KONFeature)! - ### Breaking changes

  - **Removed `Spinner` component** — The standalone Spinner component has been removed.
  - **Removed `setup` utilities** — `setupModalConfig` and `setupReferral` from `utils/setup.ts` are no longer available. Referral setup is now handled by `@frak-labs/core-sdk`'s `setupReferral` action directly.
  - **Removed CSS Modules** — `ButtonShare.module.css`, `ButtonWallet.module.css`, and `OpenInAppButton.module.css` have been replaced by CSS-in-TS styling (`sharedCss`, `styleManager`).
  - **Replaced `getCurrentReward` with `formatReward`** — The reward formatting utility has been rewritten with a new API.
  - **Refactored `initFrakSdk`** — The global `frakSetupInProgress` flag is removed; concurrent initialization is now deduplicated via `withCache`. The function is synchronous-first (returns a `Promise<void>`). Core SDK is now exposed as a merged `{ ...coreSdkIndex, ...coreSdkActions }` object on `window.FrakSetup.core`.

### Minor Changes

- [#143](https://github.com/frak-id/wallet/pull/143) [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822) Thanks [@KONFeature](https://github.com/KONFeature)! - ### New features

  - **`Banner` component** — New web component for displaying referral reward banners and in-app browser escape prompts. Supports placement-based customization, interaction type filtering, and preview mode for theme editors.
  - **`PostPurchase` component** — New web component for post-checkout referral sharing with referrer/referee variants, purchase tracking fallback, and reward display with `{REWARD}` template placeholders.
  - **New hooks**: `useGlobalComponents` (manages global component registration), `useLightDomStyles` (injects styles into the Light DOM), `usePlacement` (resolves backend-driven placement config).
  - **Enhanced `useReward`** — Extended with richer reward data and interaction type filtering.
  - **Enhanced `useClientReady`** — Improved readiness detection with backend config awareness.
  - **New utilities**: `embeddedWallet` (embedded wallet helpers), `sharedCss` (shared CSS-in-TS styles), `sharingPage` (sharing page integration), `styleManager` (Light DOM style injection), `onDocumentReady` (DOM readiness helper).
  - **`GiftIcon` SVG component** added.

### Patch Changes

- [#143](https://github.com/frak-id/wallet/pull/143) [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822) Thanks [@KONFeature](https://github.com/KONFeature)! - ### Internal improvements

  - Refactored `ButtonShare`, `ButtonWallet`, and `OpenInAppButton` components with updated styling and improved structure.
  - Migrated build configuration (`tsdown.config.ts`) with updated output handling.
  - Updated test setup and vitest configuration.

- Updated dependencies [[`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822), [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822)]:
  - @frak-labs/core-sdk@1.0.0

## 0.0.26

### Patch Changes

- [#137](https://github.com/frak-id/wallet/pull/137) [`42b83e7`](https://github.com/frak-id/wallet/commit/42b83e79adaabcc9b67ce88ddb95075046c379e4) Thanks [@KONFeature](https://github.com/KONFeature)! - Add support for anonymous sharing link creation

- Updated dependencies [[`42b83e7`](https://github.com/frak-id/wallet/commit/42b83e79adaabcc9b67ce88ddb95075046c379e4)]:
  - @frak-labs/core-sdk@0.2.1

## 0.0.25

### Patch Changes

- [#130](https://github.com/frak-id/wallet/pull/130) [`e93ee6f`](https://github.com/frak-id/wallet/commit/e93ee6f30733aaf92b9572b479d9a72e9bf0b5b4) Thanks [@KONFeature](https://github.com/KONFeature)! - Make CDN imports environment-aware using build-time CDN_TAG replacement, ensuring beta releases point to `@beta` tag instead of `@latest`

- Updated dependencies [[`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98), [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98), [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98)]:
  - @frak-labs/frame-connector@0.2.0
  - @frak-labs/core-sdk@0.2.0

## 0.0.24

### Patch Changes

- Updated dependencies [[`5947e2e`](https://github.com/frak-id/wallet/commit/5947e2ebfd449ebf54b2a1e9e311795419f26991)]:
  - @frak-labs/core-sdk@0.1.1

## 0.0.23

### Patch Changes

- [#113](https://github.com/frak-id/wallet/pull/113) [`3b111c4`](https://github.com/frak-id/wallet/commit/3b111c44109e7bd23e2b7fbe4056b8c153af101d) Thanks [@KONFeature](https://github.com/KONFeature)! - Review inter frame communication (sso <> wallet | sdk <> wallet)

- [#113](https://github.com/frak-id/wallet/pull/113) [`2ff23da`](https://github.com/frak-id/wallet/commit/2ff23dad85825d0b28ea1b4ad743f37405711b01) Thanks [@KONFeature](https://github.com/KONFeature)! - Publish @frak-labs/frame-connector as a standalone package - a type-safe RPC layer for cross-window postMessage communication

- Updated dependencies [[`3b111c4`](https://github.com/frak-id/wallet/commit/3b111c44109e7bd23e2b7fbe4056b8c153af101d), [`2ff23da`](https://github.com/frak-id/wallet/commit/2ff23dad85825d0b28ea1b4ad743f37405711b01)]:
  - @frak-labs/frame-connector@0.1.0
  - @frak-labs/core-sdk@0.1.0

## 0.0.22

### Patch Changes

- [#108](https://github.com/frak-id/wallet/pull/108) [`ac15f08`](https://github.com/frak-id/wallet/commit/ac15f0807d63776520f9f954148da1ac87d7bd7b) Thanks [@KONFeature](https://github.com/KONFeature)! - Round reward amount instead of ceiling them in the UI

- Updated dependencies [[`ac15f08`](https://github.com/frak-id/wallet/commit/ac15f0807d63776520f9f954148da1ac87d7bd7b)]:
  - @frak-labs/core-sdk@0.0.19

## 0.0.21

### Patch Changes

- [#105](https://github.com/frak-id/wallet/pull/105) [`2538a52`](https://github.com/frak-id/wallet/commit/2538a52bcd2ff9b55bddd12a07c7309a28d29b7e) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix openpanel analytics

- Updated dependencies [[`2538a52`](https://github.com/frak-id/wallet/commit/2538a52bcd2ff9b55bddd12a07c7309a28d29b7e)]:
  - @frak-labs/core-sdk@0.0.18

## 0.0.20

### Patch Changes

- [#103](https://github.com/frak-id/wallet/pull/103) [`333691e`](https://github.com/frak-id/wallet/commit/333691ec7b35768368731584c842d093cef61c05) Thanks [@KONFeature](https://github.com/KONFeature)! - Add analytics tracking within the SDK

- Updated dependencies [[`333691e`](https://github.com/frak-id/wallet/commit/333691ec7b35768368731584c842d093cef61c05)]:
  - @frak-labs/core-sdk@0.0.17

## 0.0.19

### Patch Changes

- [#93](https://github.com/frak-id/wallet/pull/93) [`1772437`](https://github.com/frak-id/wallet/commit/1772437ef7aee3e920de32b721df212c0c8a085b) Thanks [@srod](https://github.com/srod)! - Handle new `redirect` lifecycle event to exit social inapp browser

- Updated dependencies [[`1772437`](https://github.com/frak-id/wallet/commit/1772437ef7aee3e920de32b721df212c0c8a085b)]:
  - @frak-labs/core-sdk@0.0.16

## 0.0.18

### Patch Changes

- [#76](https://github.com/frak-id/wallet/pull/76) [`6afe559`](https://github.com/frak-id/wallet/commit/6afe5598b1a0be7642499c4d230bea882cd862ca) Thanks [@srod](https://github.com/srod)! - 🔧 Update import paths for CborEncoder and CborDecoder to include index.js

- Updated dependencies [[`6afe559`](https://github.com/frak-id/wallet/commit/6afe5598b1a0be7642499c4d230bea882cd862ca)]:
  - @frak-labs/core-sdk@0.0.15

## 0.0.17

### Patch Changes

- [#73](https://github.com/frak-id/wallet/pull/73) [`4dc9621`](https://github.com/frak-id/wallet/commit/4dc962139594cc8aed9699d918f0cde692325709) Thanks [@srod](https://github.com/srod)! - ✨ Initialize components SDK in loader

- Updated dependencies [[`4dc9621`](https://github.com/frak-id/wallet/commit/4dc962139594cc8aed9699d918f0cde692325709)]:
  - @frak-labs/core-sdk@0.0.14

## 0.0.16

### Patch Changes

- [#68](https://github.com/frak-id/wallet/pull/68) [`e655722`](https://github.com/frak-id/wallet/commit/e6557223f8eaa684b99d1e07f554ae5dc66730a3) Thanks [@KONFeature](https://github.com/KONFeature)! - Side effect of core package update

- Updated dependencies [[`6c4b99c`](https://github.com/frak-id/wallet/commit/6c4b99caafc1a144edd8ac71e0dabe4d0a38248f)]:
  - @frak-labs/core-sdk@0.0.13

## 0.0.15

### Patch Changes

- [`0cd5358`](https://github.com/frak-id/wallet/commit/0cd53582925ba5bd0c3620a1b61bf4e377b88372) Thanks [@srod](https://github.com/srod)! - ✨ Open Wallet embedded when receiving a shared link

- Updated dependencies [[`0cd5358`](https://github.com/frak-id/wallet/commit/0cd53582925ba5bd0c3620a1b61bf4e377b88372)]:
  - @frak-labs/core-sdk@0.0.12

## 0.0.14

### Patch Changes

- [`cc0e807`](https://github.com/frak-id/wallet/commit/cc0e807add74165ac56ebd3289c1d5e90bd367b9) Thanks [@srod](https://github.com/srod)! - ✨ Add BUILD_TIMESTAMP to components for dynamic CDN loading

- Updated dependencies [[`cc0e807`](https://github.com/frak-id/wallet/commit/cc0e807add74165ac56ebd3289c1d5e90bd367b9)]:
  - @frak-labs/core-sdk@0.0.11

## 0.0.13

### Patch Changes

- [#57](https://github.com/frak-id/wallet/pull/57) [`ab7e97c`](https://github.com/frak-id/wallet/commit/ab7e97c31d67d92d17f41ed4ae67e940f699a533) Thanks [@KONFeature](https://github.com/KONFeature)! - Add `frakAction` query param on website to automaticly open sharing modal

- Updated dependencies [[`fdfcdbf`](https://github.com/frak-id/wallet/commit/fdfcdbf0133fd71dd89b87b061988c0c8225c8c0), [`1764657`](https://github.com/frak-id/wallet/commit/176465722aafb9e392bcb62d6b504c6521ab71f8), [`a759718`](https://github.com/frak-id/wallet/commit/a759718b2ff4cb6be21a7b8cb535299d0517f99f), [`5951f94`](https://github.com/frak-id/wallet/commit/5951f94b7dd5fd7e655df00e85f1d7bab03cfaaa)]:
  - @frak-labs/core-sdk@0.0.10

## 0.0.12

### Patch Changes

- [`2381c27`](https://github.com/frak-id/wallet/commit/2381c274dc6240eeb96f9fd7683315ee4f052aea) Thanks [@srod](https://github.com/srod)! - ✨ Add currency support in config

- Updated dependencies [[`2381c27`](https://github.com/frak-id/wallet/commit/2381c274dc6240eeb96f9fd7683315ee4f052aea)]:
  - @frak-labs/core-sdk@0.0.9

## 0.0.11

### Patch Changes

- [`aa3c9f5`](https://github.com/frak-id/wallet/commit/aa3c9f5faf690110f4c5de5700c5e825e731941c) Thanks [@srod](https://github.com/srod)! - ✨ Build all SDK with rslib
  ✨ Build components SDK as a library to be published on NPM
  ✨ Refactor component loader for CDN distribution
- Updated dependencies [[`aa3c9f5`](https://github.com/frak-id/wallet/commit/aa3c9f5faf690110f4c5de5700c5e825e731941c)]:
  - @frak-labs/core-sdk@0.0.8

## 0.0.10

### Patch Changes

- [`4cb4784`](https://github.com/frak-id/wallet/commit/4cb47841c8299b82957606793222726aed5a1db4) Thanks [@srod](https://github.com/srod)! - 🐛 Fix `modalWalletConfig` that can be undefined

## 0.0.9

### Patch Changes

- [`2b0c2d3`](https://github.com/frak-id/wallet/commit/2b0c2d3f2f78a3ccf1eb8be1602fb72ab4a39aaf) Thanks [@srod](https://github.com/srod)! - 🐛 Fix double publish

- Updated dependencies [[`2b0c2d3`](https://github.com/frak-id/wallet/commit/2b0c2d3f2f78a3ccf1eb8be1602fb72ab4a39aaf)]:
  - @frak-labs/core-sdk@0.0.7

## 0.0.8

### Patch Changes

- [`0a82e0c`](https://github.com/frak-id/wallet/commit/0a82e0c6ea117a36ed2459fd682af52605922733) Thanks [@srod](https://github.com/srod)! - Add new config `position` to `frak-button-wallet`

- Updated dependencies [[`0a82e0c`](https://github.com/frak-id/wallet/commit/0a82e0c6ea117a36ed2459fd682af52605922733)]:
  - @frak-labs/core-sdk@0.0.6

## 0.0.7

### Patch Changes

- [`64e1a8e`](https://github.com/frak-id/wallet/commit/64e1a8eee7bde61cf1fbe1ce269bfdf66f1253f7) Thanks [@KONFeature](https://github.com/KONFeature)! - Add the option to specify a `targetInteraction` for sharing modal and the `ButtonShare` component

- Updated dependencies [[`fef225f`](https://github.com/frak-id/wallet/commit/fef225ff27b381f0b4f4575f99e44b9dc1400d03), [`fef225f`](https://github.com/frak-id/wallet/commit/fef225ff27b381f0b4f4575f99e44b9dc1400d03), [`64e1a8e`](https://github.com/frak-id/wallet/commit/64e1a8eee7bde61cf1fbe1ce269bfdf66f1253f7)]:
  - @frak-labs/core-sdk@0.0.5

## 0.0.6

### Patch Changes

- [`40b1af3`](https://github.com/frak-id/wallet/commit/40b1af3e4cc5e94da4d963d46aa7c87055223342) Thanks [@KONFeature](https://github.com/KONFeature)! - Update to latest `@frak-labs/core-sdk` version

## 0.0.5

### Patch Changes

- [`6f5c9b4`](https://github.com/frak-id/wallet/commit/6f5c9b45aafb67db173e9652830c39e7bc5b72df) Thanks [@srod](https://github.com/srod)! - ♻️ Move components to sdk/components

## 0.0.4

### Patch Changes

- [`3e3e9e2`](https://github.com/frak-id/wallet/commit/3e3e9e28d76c7146f50855f623bd9c6e9a292698) Thanks [@srod](https://github.com/srod)! - Don't load full SDK and move bundle to its folder

## 0.0.3

### Patch Changes

- [`7d5ad39`](https://github.com/frak-id/wallet/commit/7d5ad3971f0f24d78bcf4a60b4059901cf870308) Thanks [@srod](https://github.com/srod)! - Don't use workspace in package.json

## 0.0.2

### Patch Changes

- [`b6f5f60`](https://github.com/frak-id/wallet/commit/b6f5f606a11512d8ebb6008d8315cef235275b11) Thanks [@srod](https://github.com/srod)! - Initial version
