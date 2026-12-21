# @frak-labs/react-sdk

## 1.10.0

### Patch Changes

- Updated dependencies [[`e22bf07`](https://github.com/frak-id/wallet/commit/e22bf07c7d60f32a7b05b002b78ff278d6344412), [`e8337cf`](https://github.com/frak-id/wallet/commit/e8337cf45662494e548b767508417abae862fa22), [`f4a1332`](https://github.com/frak-id/wallet/commit/f4a133201c662cd089d98a0d737fddf1cf9b46e2)]:
  - @frak-labs/core-sdk@1.10.0

## 1.9.1

### Patch Changes

- Updated dependencies [[`5729264`](https://github.com/frak-id/wallet/commit/572926448ca192ac88b458fdc0a29b8b8ac4cc9c)]:
  - @frak-labs/core-sdk@1.9.1

## 1.9.0

### Patch Changes

- Updated dependencies [[`082d5bc`](https://github.com/frak-id/wallet/commit/082d5bc2e4a7c092c266376e565ce0503a94bd7e), [`9b0730f`](https://github.com/frak-id/wallet/commit/9b0730fb6f54f45073d927903ac495b29c268b45), [`a48c7ea`](https://github.com/frak-id/wallet/commit/a48c7eaf4acd8f63f701a601bae64fd5e4be7c46)]:
  - @frak-labs/core-sdk@1.9.0

## 1.8.1

### Patch Changes

- [#610](https://github.com/frak-id/wallet/pull/610) [`f120f61`](https://github.com/frak-id/wallet/commit/f120f618b0fe855b6c26e41b60d4de766064ca87) Thanks [@srod](https://github.com/srod)! - The anonymous id's key is now created, signed with and hashed by the browser's WebCrypto, so the pure-JS crypto library is no longer in your bundle: each action that carries the id is about 15 kB gz lighter (`getClientId` 19.7 → 4.6 kB, `createIFrameFrakClient` 27.2 → 12.0 kB), and the components `loader.js` drops from 37 to 22 kB. The library still loads on its own, as a separate file, where WebCrypto is missing (pages served over plain HTTP), and once for a key stored before the SDK kept its public half. Ids and proofs are unchanged, and a key stored by an earlier version keeps its id.

- [#612](https://github.com/frak-id/wallet/pull/612) [`abc0cd7`](https://github.com/frak-id/wallet/commit/abc0cd7468abb466eda6865cddf150c92172377a) Thanks [@srod](https://github.com/srod)! - Production builds with webpack, Next or Vite now work with the npm packages. Their `exports` maps no longer publish the `development` and `production` conditions, which sent those bundlers to TypeScript source they could not resolve (`Can't resolve './config'`, `Failed to resolve entry for package "@frak-labs/frame-connector"`). The code entries now resolve to `dist/`, as they already did with esbuild; core-sdk's test fixtures stay JSON files under `src/`.

- [#598](https://github.com/frak-id/wallet/pull/598) [`bf2ddb0`](https://github.com/frak-id/wallet/commit/bf2ddb0200495db2747d7e7f6071283630b2da47) Thanks [@srod](https://github.com/srod)! - Importing the SDK without using it now leaves nothing in the bundle, even when the bundler ignores `sideEffects`. The `TextEncoder` and the React contexts are marked pure, and the default environment is read when needed instead of at module load.
- Updated dependencies [[`f120f61`](https://github.com/frak-id/wallet/commit/f120f618b0fe855b6c26e41b60d4de766064ca87), [`abc0cd7`](https://github.com/frak-id/wallet/commit/abc0cd7468abb466eda6865cddf150c92172377a), [`0c7175d`](https://github.com/frak-id/wallet/commit/0c7175dd398d35da3e7cfe2385605025f8dcc349), [`bf2ddb0`](https://github.com/frak-id/wallet/commit/bf2ddb0200495db2747d7e7f6071283630b2da47)]:
  - @frak-labs/core-sdk@1.8.1
  - @frak-labs/frame-connector@1.8.1

## 1.8.0

### Minor Changes

- [#582](https://github.com/frak-id/wallet/pull/582) [`c8d0224`](https://github.com/frak-id/wallet/commit/c8d0224ea2171818eca17a1d5894c67bd484cb0a) Thanks [@srod](https://github.com/srod)! - Reward amounts show as soon as the SDK is set up. New `getMerchantRewards()` reads the merchant's rewards from the backend without the wallet iframe (5 min cache, memory and `localStorage`, so a new session within that window makes no request), `setupClient` starts it early, `getMerchantInformation()` is built on it, and the share button, banner and ambassador page no longer wait for the client. They wait only for setup, which `sdkConfigStore.isScoped` now reports; `setupClient` publishes the environment before it. The page hands what it fetched to the listener through a new `merchant-rewards` lifecycle event.
  
  `getMerchantInformation()` (and so `useGetMerchantInformation()`) can now reject with a plain `Error` when the rewards request fails, not only with a `FrakRpcError`; the hook's error type is now `FrakRpcError | Error`.

### Patch Changes

- [#581](https://github.com/frak-id/wallet/pull/581) [`5556326`](https://github.com/frak-id/wallet/commit/5556326dd3aeb2dd30d4e32cd0b5ad00db7eaabb) Thanks [@KONFeature](https://github.com/KONFeature)! - The SDK now sends its analytics events to Frak's PostHog project instead of OpenPanel, through a small built-in client (no `posthog-js`, no `@openpanel/web` dependency, no cookie). Events stay anonymous: they are keyed on the SDK client id, never tied to a person profile on the merchant page, and carry `sdk_version`, `merchant_id`, `domain` and, once connected, the user's `wallet`. The merchant page keeps one analytics session in `sessionStorage`, shared with the wallet iframe through a `sessionId` parameter on the listener URL and `sdkSessionId` on `resolved-config`. No exception or page view is collected on the merchant page.
  
  `FrakClient.openPanel` is replaced by `FrakClient.analytics` (`SdkAnalytics`: `capture`, `register`, `flush`, `distinctId`, `sessionId`); on the CDN build, `window.FrakSetup.client.openPanel` is gone the same way. `trackEvent(client, event, properties)` is called as before with a `FrakClient` and now reads `client.analytics`: its first parameter is typed `Pick<FrakClient, "analytics">`, so a hand-built `{ openPanel }` object no longer type-checks. `createSdkOpenPanel` and `createPostHogMirror` are removed; `getSdkAnalytics()` returns the page's analytics client. `destroy()` releases it, and the last client destroyed on a page flushes and detaches it.
  
  Every URL an event carries (page URL, referrer, or any URL inside a property) keeps only its `utm_*` query parameters: every other parameter, the fragment and any credentials are dropped before sending. `createPostHogClient` and `getStoredId` are exported for Frak's own apps; they are not part of the documented API and may change in any release.
  
  `minor` on `core-sdk` despite the removals: `openPanel` exposed a third-party client so the SDK could send its own events, and nothing outside Frak's packages had a reason to call it; the documented actions and components are unchanged, and `trackEvent` keeps its call shape. An integrator who did read `client.openPanel` should switch to `client.analytics`.
- Updated dependencies [[`c8d0224`](https://github.com/frak-id/wallet/commit/c8d0224ea2171818eca17a1d5894c67bd484cb0a), [`5556326`](https://github.com/frak-id/wallet/commit/5556326dd3aeb2dd30d4e32cd0b5ad00db7eaabb)]:
  - @frak-labs/core-sdk@1.8.0

## 1.7.4

### Patch Changes

- Updated dependencies [[`ea0b2ae`](https://github.com/frak-id/wallet/commit/ea0b2aef8fd3d3100aff2e0ac366bfd1851f154d), [`e723622`](https://github.com/frak-id/wallet/commit/e7236223cb7069341294001d0b1371faff60c79d), [`dd4f038`](https://github.com/frak-id/wallet/commit/dd4f038b408d1d1c9270c4bd38a988a53950b51f), [`bec13f0`](https://github.com/frak-id/wallet/commit/bec13f080a7e762d71b996c881662e3d7432121e)]:
  - @frak-labs/core-sdk@1.7.4

## 1.7.3

### Patch Changes

- Updated dependencies [[`8ddbc4c`](https://github.com/frak-id/wallet/commit/8ddbc4cbd5ca373dc780265cda768f9b9839644f)]:
  - @frak-labs/core-sdk@1.7.3

## 1.7.2

### Patch Changes

- Updated dependencies [[`857e09b`](https://github.com/frak-id/wallet/commit/857e09b3f0272d8c8dae4cf8aa1b202ad1f5132e)]:
  - @frak-labs/core-sdk@1.7.2

## 1.7.1

### Patch Changes

- Updated dependencies [[`1c9dca4`](https://github.com/frak-id/wallet/commit/1c9dca4aa6467069b71d567cb28070dfd592dec3), [`6735782`](https://github.com/frak-id/wallet/commit/673578255a68148fdf0a9c798625965097f7861e), [`09e05be`](https://github.com/frak-id/wallet/commit/09e05bedbab77ea473d92861851e97943fbb45a2)]:
  - @frak-labs/core-sdk@1.7.1
  - @frak-labs/frame-connector@1.7.1

## 1.7.0

### Patch Changes

- [#448](https://github.com/frak-id/wallet/pull/448) [`e1ce4a0`](https://github.com/frak-id/wallet/commit/e1ce4a0b1756e4544a420d900781b0a6de2d7e30) Thanks [@srod](https://github.com/srod)! - `FrakIFrameClientProvider` now creates a fresh client when it mounts again, instead of reusing the previous one bound to a removed iframe, and detaches its client when it unmounts. `client.destroy()` accepts `{ detachOnly: true }` to stop a client's listeners and timers while keeping its iframe and the cached merchant config. A client whose iframe has left the DOM detaches itself on the next lifecycle message instead of acting on it.
- Updated dependencies [[`e1ce4a0`](https://github.com/frak-id/wallet/commit/e1ce4a0b1756e4544a420d900781b0a6de2d7e30), [`0cb4743`](https://github.com/frak-id/wallet/commit/0cb4743932f92b82cb20db6f43d7f05984eac95e)]:
  - @frak-labs/core-sdk@1.7.0
  - @frak-labs/frame-connector@1.7.0

## 1.6.0

### Patch Changes

- Updated dependencies [[`82c3e61`](https://github.com/frak-id/wallet/commit/82c3e611d25603799c02a35297eaae6c7d4c19e3)]:
  - @frak-labs/core-sdk@1.6.0

## 1.5.5

### Patch Changes

- Updated dependencies [[`23b299b`](https://github.com/frak-id/wallet/commit/23b299b7c37fd9c39e5ba25307cf79145c491e62), [`3be24e0`](https://github.com/frak-id/wallet/commit/3be24e0e050d8cb6190b36d308c23bb60dc73afc)]:
  - @frak-labs/core-sdk@1.5.5

## 1.5.4

### Patch Changes

- Updated dependencies [[`0990bfc`](https://github.com/frak-id/wallet/commit/0990bfc8e36389445a51472d12947f24f3f0ffcb), [`02bc412`](https://github.com/frak-id/wallet/commit/02bc41295e5cd1d873d15ec91f669911e7090266), [`d9d53c9`](https://github.com/frak-id/wallet/commit/d9d53c9a588a16068463f5369d89875e7530f007)]:
  - @frak-labs/core-sdk@1.5.4

## 1.5.3

### Patch Changes

- Updated dependencies [[`5acdddd`](https://github.com/frak-id/wallet/commit/5acddddadfd836d3bf77c0a5070f0e79471149f6)]:
  - @frak-labs/core-sdk@1.5.3

## 1.5.2

### Patch Changes

- [#336](https://github.com/frak-id/wallet/pull/336) [`4724991`](https://github.com/frak-id/wallet/commit/472499121b34a5e5717c344305dfddefa13664ce) Thanks [@srod](https://github.com/srod)! - Published through npm trusted publishing, with a provenance attestation.
- Updated dependencies [[`4724991`](https://github.com/frak-id/wallet/commit/472499121b34a5e5717c344305dfddefa13664ce)]:
  - @frak-labs/frame-connector@1.5.2
  - @frak-labs/core-sdk@1.5.2

## 1.5.1

### Patch Changes

- Updated dependencies [[`b270162`](https://github.com/frak-id/wallet/commit/b2701622966a3e76540b37c87da70a208cfed23a), [`ce9ef54`](https://github.com/frak-id/wallet/commit/ce9ef54b6629f14d2c8a72afc97225b600f68d00)]:
  - @frak-labs/core-sdk@1.5.1

## 1.5.0

### Patch Changes

- Updated dependencies [[`2020de0`](https://github.com/frak-id/wallet/commit/2020de05c5e4b5548f17c41df121b1febb45cfe4), [`3577d7f`](https://github.com/frak-id/wallet/commit/3577d7f5ca6218cfcfcd67a3195556cc40c4d608)]:
  - @frak-labs/core-sdk@1.5.0

## 1.4.2

### Patch Changes

- Updated dependencies [[`ddb7798`](https://github.com/frak-id/wallet/commit/ddb7798108c006bd7d5d655ab519b3f918c0c3b8), [`db0cca3`](https://github.com/frak-id/wallet/commit/db0cca3545d45518f3721416148f64ebc3f840e8)]:
  - @frak-labs/core-sdk@1.4.2

## 1.4.1

### Patch Changes

- Updated dependencies [[`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63), [`132c7d5`](https://github.com/frak-id/wallet/commit/132c7d5f935ab74bb5b9451ec21246d8fa279e63)]:
  - @frak-labs/core-sdk@1.4.1

## 1.4.0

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

### Patch Changes

- Updated dependencies [[`2d6912c`](https://github.com/frak-id/wallet/commit/2d6912ce8fbca937ed058ce957870bc77a6e8f98), [`ee02d5b`](https://github.com/frak-id/wallet/commit/ee02d5bdb51e3eb141e290aa5114acb3a5e9c0d1), [`2b5f2cc`](https://github.com/frak-id/wallet/commit/2b5f2cc5892267400e13fd039887332891675455), [`ce242a0`](https://github.com/frak-id/wallet/commit/ce242a0a094230bc23fcfa377793b2b924ac913e), [`c42f254`](https://github.com/frak-id/wallet/commit/c42f2540e42e5c776e04f83ccdcb19b1c389887f)]:
  - @frak-labs/core-sdk@1.4.0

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

### Patch Changes

- [#287](https://github.com/frak-id/wallet/pull/287) [`692768a`](https://github.com/frak-id/wallet/commit/692768a5050ab6532d4b99f4da1d19d1377a48c7) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix `client.request is not a function` in `FrakIFrameClientProvider` when the app persists its react-query cache.

  The client is held in a `useQuery`, so a persister wrote it to storage. Serialising drops `request` and flattens the connection promises, and the infinite `staleTime` meant the dead object was never refetched — so every consumer (`useSiweAuthenticate`, `useOpenSso`, …) threw on the second page load. The query now opts out of persistence via `meta.storable`, the convention app-level `shouldDehydrateQuery` predicates already read. The listener URL stays persisted.

- Updated dependencies [[`e3976ce`](https://github.com/frak-id/wallet/commit/e3976ce2b9af1f1f7a13e9999d63032a748e5d77), [`47c25a0`](https://github.com/frak-id/wallet/commit/47c25a069fa524e692b0eec6fe71265cd92b01d1), [`a8cd523`](https://github.com/frak-id/wallet/commit/a8cd5239d5ccb5dd81568ff036bb40bbd4ef6f1a), [`d35e17b`](https://github.com/frak-id/wallet/commit/d35e17be398f74793f643f2ff7cc73b8a2c0df39), [`833c5a2`](https://github.com/frak-id/wallet/commit/833c5a23d1cf6f8e2390693faca691de181cce4e), [`26c3402`](https://github.com/frak-id/wallet/commit/26c34023a0acbcc507827f185a63130ecb748935)]:
  - @frak-labs/core-sdk@1.3.0
  - @frak-labs/frame-connector@1.3.0

## 1.2.1

### Patch Changes

- Updated dependencies [[`f08dae9`](https://github.com/frak-id/wallet/commit/f08dae9e4b03bf4d4cf9240f099eb6dd8fbc6cc7)]:
  - @frak-labs/core-sdk@1.2.1

## 1.2.0

### Patch Changes

- Updated dependencies [[`9afaea3`](https://github.com/frak-id/wallet/commit/9afaea317fa7e2453c918b66d55e02dd611acbd9)]:
  - @frak-labs/core-sdk@1.2.0

## 1.1.6

### Patch Changes

- Updated dependencies [[`9cda98b`](https://github.com/frak-id/wallet/commit/9cda98ba7815d4e7a29b11c5997671b25e5a1fbb), [`1b323a2`](https://github.com/frak-id/wallet/commit/1b323a2f1915d0cff8e4a52722e82cd2412ee20d), [`461237d`](https://github.com/frak-id/wallet/commit/461237daa253de89074cf475cbff7e415dec7ab7)]:
  - @frak-labs/core-sdk@1.1.6

## 1.1.5

### Patch Changes

- Updated dependencies [[`51c75cc`](https://github.com/frak-id/wallet/commit/51c75ccb58e021af89f3d06006b318f511ffc2c2), [`fa88de8`](https://github.com/frak-id/wallet/commit/fa88de8c22db74b58506f503dbd0f6255c1ba25f)]:
  - @frak-labs/core-sdk@1.1.5

## 1.1.4

### Patch Changes

- Updated dependencies [[`9a1798c`](https://github.com/frak-id/wallet/commit/9a1798cfe397f0b6b4dc4049f5d8bab0587cc4d7)]:
  - @frak-labs/core-sdk@1.1.4

## 1.1.3

### Patch Changes

- Updated dependencies [[`fc984f3`](https://github.com/frak-id/wallet/commit/fc984f3d16f6f2757983ad7bc6e0337ec509422a)]:
  - @frak-labs/core-sdk@1.1.3

## 1.1.2

### Patch Changes

- Updated dependencies [[`2a4c95e`](https://github.com/frak-id/wallet/commit/2a4c95ee770b4eb48cd04c4a434f817643cc8c7a)]:
  - @frak-labs/core-sdk@1.1.2

## 1.1.1

### Patch Changes

- Updated dependencies [[`2df08c0`](https://github.com/frak-id/wallet/commit/2df08c0286f5850b1fddf7a3250e89e4c05ee61a)]:
  - @frak-labs/core-sdk@1.1.1

## 1.1.0

### Minor Changes

- [#183](https://github.com/frak-id/wallet/pull/183) [`4d6e2ae`](https://github.com/frak-id/wallet/commit/4d6e2ae7f819eb226169f3c938e4d07607db9f50) Thanks [@KONFeature](https://github.com/KONFeature)! - ✨ feat: Add `preload` option to `FrakWalletSdkConfig` allowing consumers to specify which views inside the listener iframe should be preloaded. Defaults to `["sharing"]`.

### Patch Changes

- Updated dependencies [[`4d6e2ae`](https://github.com/frak-id/wallet/commit/4d6e2ae7f819eb226169f3c938e4d07607db9f50), [`b1ac0d2`](https://github.com/frak-id/wallet/commit/b1ac0d207b225cc462b290a4c68b02b06600adac), [`9ddf96b`](https://github.com/frak-id/wallet/commit/9ddf96b22b9c310c4c779b63c4088254e973344d), [`ec55f4a`](https://github.com/frak-id/wallet/commit/ec55f4a700d8169da58e24bf0dff68c082fa6994), [`ec55f4a`](https://github.com/frak-id/wallet/commit/ec55f4a700d8169da58e24bf0dff68c082fa6994)]:
  - @frak-labs/core-sdk@1.1.0

## 1.0.2

### Patch Changes

- Updated dependencies [[`33c2534`](https://github.com/frak-id/wallet/commit/33c2534b06b781a1d0c975b8ab400e9497eeac51)]:
  - @frak-labs/core-sdk@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [[`6e64da9`](https://github.com/frak-id/wallet/commit/6e64da91da66c4b6e02b430005c908eecf2e42aa), [`d55d777`](https://github.com/frak-id/wallet/commit/d55d777f2713c57d8f95fb35ade13fcd7b018ed9), [`799b5c9`](https://github.com/frak-id/wallet/commit/799b5c91e6cfd4453d6daf8db826c8a2e9dc2910), [`e8786d1`](https://github.com/frak-id/wallet/commit/e8786d1ddfabd5354617d7049a65084ede5b4b3a), [`3fb1915`](https://github.com/frak-id/wallet/commit/3fb1915a0d5d4fcd92af196afb3332f5814c87dc)]:
  - @frak-labs/core-sdk@1.0.1

## 1.0.0

### Minor Changes

- [#143](https://github.com/frak-id/wallet/pull/143) [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822) Thanks [@KONFeature](https://github.com/KONFeature)! - ### New hooks

  - **`useDisplaySharingPage`** — Mutation hook wrapping the new `displaySharingPage()` action. Displays a full-page sharing UI with product info and share/copy buttons.
  - **`useGetMergeToken`** — Query hook wrapping the new `getMergeToken()` action. Fetches a merge token for in-app browser redirect flows.
  - **`useGetUserReferralStatus`** — Query hook wrapping the new `getUserReferralStatus()` action. Returns the current user's referral status on the merchant.
  - **`useSetupReferral`** — Fire-and-forget hook wrapping the new `setupReferral()` action. Auto-processes referral context and dispatches `"frak:referral-success"` DOM event.

  ### Updated hooks

  - **`useDisplayModal`** — Now accepts an optional `placement` field in the mutation variables.
  - **`useGetMerchantInformation`** — Now accepts an optional `cacheTime` parameter to configure core SDK caching.
  - **`useReferralInteraction`** — Simplified to use `referralInteraction()` directly instead of manually gathering URL context and wallet status. Now runs once (no duplicate tracking on wallet status changes) and dispatches `"frak:referral-success"` DOM event on success.

  ### Internal improvements

  - Updated dev dependencies: TypeScript 6, Vitest 4.1, jsdom 29, tsdown 0.21.
  - Removed `@frak-labs/dev-tooling` dev dependency.

### Patch Changes

- Updated dependencies [[`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822), [`c7bbb51`](https://github.com/frak-id/wallet/commit/c7bbb5179dd8d04d5b99f573727f15fbe36c0822)]:
  - @frak-labs/core-sdk@1.0.0

## 0.2.1

### Patch Changes

- [#137](https://github.com/frak-id/wallet/pull/137) [`42b83e7`](https://github.com/frak-id/wallet/commit/42b83e79adaabcc9b67ce88ddb95075046c379e4) Thanks [@KONFeature](https://github.com/KONFeature)! - Add support for anonymous sharing link creation

- Updated dependencies [[`42b83e7`](https://github.com/frak-id/wallet/commit/42b83e79adaabcc9b67ce88ddb95075046c379e4)]:
  - @frak-labs/core-sdk@0.2.1

## 0.2.0

### Minor Changes

- [#133](https://github.com/frak-id/wallet/pull/133) [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98) Thanks [@srod](https://github.com/srod)! - Remove deprecated `useTrackArrival`, `useLogin`, and `useSendInteraction` hooks in favor of unified interaction tracking API.

- [#133](https://github.com/frak-id/wallet/pull/133) [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98) Thanks [@srod](https://github.com/srod)! - SDK v2: Add `ensureIdentity` action, `merchantId` session persistence, `trackArrival` action, SSO param generation and redirect handling. Add `clientId` to iframe URL params and analytics events. Hide internal types and fix `QueryOptions` generic.

### Patch Changes

- Updated dependencies [[`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98), [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98), [`a6c77fd`](https://github.com/frak-id/wallet/commit/a6c77fd2155a7a2038a13e6a766b160897aa2f98)]:
  - @frak-labs/frame-connector@0.2.0
  - @frak-labs/core-sdk@0.2.0

## 0.1.1

### Patch Changes

- [#127](https://github.com/frak-id/wallet/pull/127) [`5947e2e`](https://github.com/frak-id/wallet/commit/5947e2ebfd449ebf54b2a1e9e311795419f26991) Thanks [@srod](https://github.com/srod)! - Improve tracking of the user_referred events with multiple sub events

- Updated dependencies [[`5947e2e`](https://github.com/frak-id/wallet/commit/5947e2ebfd449ebf54b2a1e9e311795419f26991)]:
  - @frak-labs/core-sdk@0.1.1

## 0.1.0

### Patch Changes

- [#113](https://github.com/frak-id/wallet/pull/113) [`3b111c4`](https://github.com/frak-id/wallet/commit/3b111c44109e7bd23e2b7fbe4056b8c153af101d) Thanks [@KONFeature](https://github.com/KONFeature)! - Review inter frame communication (sso <> wallet | sdk <> wallet)

- [#113](https://github.com/frak-id/wallet/pull/113) [`2ff23da`](https://github.com/frak-id/wallet/commit/2ff23dad85825d0b28ea1b4ad743f37405711b01) Thanks [@KONFeature](https://github.com/KONFeature)! - Publish @frak-labs/frame-connector as a standalone package - a type-safe RPC layer for cross-window postMessage communication

- Updated dependencies [[`3b111c4`](https://github.com/frak-id/wallet/commit/3b111c44109e7bd23e2b7fbe4056b8c153af101d), [`2ff23da`](https://github.com/frak-id/wallet/commit/2ff23dad85825d0b28ea1b4ad743f37405711b01)]:
  - @frak-labs/frame-connector@0.1.0
  - @frak-labs/core-sdk@0.1.0

## 0.0.19

### Patch Changes

- Updated dependencies [[`ac15f08`](https://github.com/frak-id/wallet/commit/ac15f0807d63776520f9f954148da1ac87d7bd7b)]:
  - @frak-labs/core-sdk@0.0.19

## 0.0.18

### Patch Changes

- [#105](https://github.com/frak-id/wallet/pull/105) [`2538a52`](https://github.com/frak-id/wallet/commit/2538a52bcd2ff9b55bddd12a07c7309a28d29b7e) Thanks [@KONFeature](https://github.com/KONFeature)! - Fix openpanel analytics

- Updated dependencies [[`2538a52`](https://github.com/frak-id/wallet/commit/2538a52bcd2ff9b55bddd12a07c7309a28d29b7e)]:
  - @frak-labs/core-sdk@0.0.18

## 0.0.17

### Patch Changes

- [#103](https://github.com/frak-id/wallet/pull/103) [`333691e`](https://github.com/frak-id/wallet/commit/333691ec7b35768368731584c842d093cef61c05) Thanks [@KONFeature](https://github.com/KONFeature)! - Add analytics tracking within the SDK

- Updated dependencies [[`333691e`](https://github.com/frak-id/wallet/commit/333691ec7b35768368731584c842d093cef61c05)]:
  - @frak-labs/core-sdk@0.0.17

## 0.0.16

### Patch Changes

- [#93](https://github.com/frak-id/wallet/pull/93) [`1772437`](https://github.com/frak-id/wallet/commit/1772437ef7aee3e920de32b721df212c0c8a085b) Thanks [@srod](https://github.com/srod)! - Handle new `redirect` lifecycle event to exit social inapp browser

- Updated dependencies [[`1772437`](https://github.com/frak-id/wallet/commit/1772437ef7aee3e920de32b721df212c0c8a085b)]:
  - @frak-labs/core-sdk@0.0.16

## 0.0.15

### Patch Changes

- [#76](https://github.com/frak-id/wallet/pull/76) [`6afe559`](https://github.com/frak-id/wallet/commit/6afe5598b1a0be7642499c4d230bea882cd862ca) Thanks [@srod](https://github.com/srod)! - 🔧 Update import paths for CborEncoder and CborDecoder to include index.js

- Updated dependencies [[`6afe559`](https://github.com/frak-id/wallet/commit/6afe5598b1a0be7642499c4d230bea882cd862ca)]:
  - @frak-labs/core-sdk@0.0.15

## 0.0.14

### Patch Changes

- [#73](https://github.com/frak-id/wallet/pull/73) [`4dc9621`](https://github.com/frak-id/wallet/commit/4dc962139594cc8aed9699d918f0cde692325709) Thanks [@srod](https://github.com/srod)! - ✨ Initialize components SDK in loader

- Updated dependencies [[`4dc9621`](https://github.com/frak-id/wallet/commit/4dc962139594cc8aed9699d918f0cde692325709)]:
  - @frak-labs/core-sdk@0.0.14

## 0.0.13

### Patch Changes

- Updated dependencies [[`6c4b99c`](https://github.com/frak-id/wallet/commit/6c4b99caafc1a144edd8ac71e0dabe4d0a38248f)]:
  - @frak-labs/core-sdk@0.0.13

## 0.0.12

### Patch Changes

- [`0cd5358`](https://github.com/frak-id/wallet/commit/0cd53582925ba5bd0c3620a1b61bf4e377b88372) Thanks [@srod](https://github.com/srod)! - ✨ Open Wallet embedded when receiving a shared link

- Updated dependencies [[`0cd5358`](https://github.com/frak-id/wallet/commit/0cd53582925ba5bd0c3620a1b61bf4e377b88372)]:
  - @frak-labs/core-sdk@0.0.12

## 0.0.11

### Patch Changes

- [`cc0e807`](https://github.com/frak-id/wallet/commit/cc0e807add74165ac56ebd3289c1d5e90bd367b9) Thanks [@srod](https://github.com/srod)! - ✨ Add BUILD_TIMESTAMP to components for dynamic CDN loading

- Updated dependencies [[`cc0e807`](https://github.com/frak-id/wallet/commit/cc0e807add74165ac56ebd3289c1d5e90bd367b9)]:
  - @frak-labs/core-sdk@0.0.11

## 0.0.10

### Patch Changes

- Updated dependencies [[`fdfcdbf`](https://github.com/frak-id/wallet/commit/fdfcdbf0133fd71dd89b87b061988c0c8225c8c0), [`1764657`](https://github.com/frak-id/wallet/commit/176465722aafb9e392bcb62d6b504c6521ab71f8), [`a759718`](https://github.com/frak-id/wallet/commit/a759718b2ff4cb6be21a7b8cb535299d0517f99f), [`5951f94`](https://github.com/frak-id/wallet/commit/5951f94b7dd5fd7e655df00e85f1d7bab03cfaaa)]:
  - @frak-labs/core-sdk@0.0.10

## 0.0.9

### Patch Changes

- [`2381c27`](https://github.com/frak-id/wallet/commit/2381c274dc6240eeb96f9fd7683315ee4f052aea) Thanks [@srod](https://github.com/srod)! - ✨ Add currency support in config

- Updated dependencies [[`2381c27`](https://github.com/frak-id/wallet/commit/2381c274dc6240eeb96f9fd7683315ee4f052aea)]:
  - @frak-labs/core-sdk@0.0.9

## 0.0.8

### Patch Changes

- [`aa3c9f5`](https://github.com/frak-id/wallet/commit/aa3c9f5faf690110f4c5de5700c5e825e731941c) Thanks [@srod](https://github.com/srod)! - ✨ Build all SDK with rslib
  ✨ Build components SDK as a library to be published on NPM
  ✨ Refactor component loader for CDN distribution
- Updated dependencies [[`aa3c9f5`](https://github.com/frak-id/wallet/commit/aa3c9f5faf690110f4c5de5700c5e825e731941c)]:
  - @frak-labs/core-sdk@0.0.8

## 0.0.7

### Patch Changes

- [`2b0c2d3`](https://github.com/frak-id/wallet/commit/2b0c2d3f2f78a3ccf1eb8be1602fb72ab4a39aaf) Thanks [@srod](https://github.com/srod)! - 🐛 Fix double publish

- Updated dependencies [[`2b0c2d3`](https://github.com/frak-id/wallet/commit/2b0c2d3f2f78a3ccf1eb8be1602fb72ab4a39aaf)]:
  - @frak-labs/core-sdk@0.0.7

## 0.0.6

### Patch Changes

- Updated dependencies [[`0a82e0c`](https://github.com/frak-id/wallet/commit/0a82e0c6ea117a36ed2459fd682af52605922733)]:
  - @frak-labs/core-sdk@0.0.6

## 0.0.5

### Patch Changes

- Updated dependencies [[`fef225f`](https://github.com/frak-id/wallet/commit/fef225ff27b381f0b4f4575f99e44b9dc1400d03), [`fef225f`](https://github.com/frak-id/wallet/commit/fef225ff27b381f0b4f4575f99e44b9dc1400d03), [`64e1a8e`](https://github.com/frak-id/wallet/commit/64e1a8eee7bde61cf1fbe1ce269bfdf66f1253f7)]:
  - @frak-labs/core-sdk@0.0.5

## 0.0.4

### Patch Changes

- Updated dependencies [[`ab40feb`](https://github.com/frak-id/wallet/commit/ab40feb34e0e720027cba6090a70bf5a7aa1c867)]:
  - @frak-labs/core-sdk@0.0.4

## 0.0.3

### Patch Changes

- [`d36568a`](https://github.com/frak-id/wallet/commit/d36568a662fa76de7ea1ce838a065062fa2daee0) Thanks [@srod](https://github.com/srod)! - Initial publish

## 0.0.2

### Patch Changes

- Updated dependencies [[`b18a684`](https://github.com/frak-id/wallet/commit/b18a6841e5faa3523f178603729b7b4f6fe8dea7)]:
  - @frak-labs/core-sdk@0.0.2
