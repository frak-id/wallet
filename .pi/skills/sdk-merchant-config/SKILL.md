---
name: sdk-merchant-config
description: Model-check the web SDK's merchant config lifecycle (sdk/core sdkConfigStore.ts, loadCachedConfig.ts, setupClient.ts, and postConnectionSetup / sendLifecycleConfig / destroy in createIFrameFrakClient.ts, against the listener's last-write-wins handleResolvedConfig) with TLA+/TLC over every ordering of cache state, /user/merchant/resolve success or failure, iframe connect, sends, RPC requests, destroy and reloads. Use before merging any change to those files, including fixes for FRA-444, to show the listener always gets a context, never ends on a stale config, never loses trust it had, and the localStorage cache holds only backend config.
---

# Web SDK merchant config model

Every merchant page runs this code on every load. A wrong ordering here leaves the listener without the merchant (requests hang), with an old config, or in display-only mode with interactions disabled. And because the config is cached in `localStorage`, a bad value can stick around for later loads too. Tests cover the orderings someone wrote down. This model covers every ordering of the steps below, within the bounds in `model/MerchantConfig.cfg`.

## The rules

| Rule | Sentence | Harm when broken | Status |
| --- | --- | --- | --- |
| `ListenerEndsOnLatest` | Once setup is done and every send has landed, the listener holds the same config as `window.__frakSdkConfig`. | The listener keeps the stale cached config after a fresh one arrived. | holds |
| `ContextAlwaysArrives` | Once setup is done on a connected client, `contextSent` has resolved. | Every RPC request waits on `contextSent` forever. | holds |
| `NoRequestBeforeContext` | No RPC request reaches the listener before a `resolved-config`. | The listener rejects it with "No resolving context available". | holds |
| `NoTrustDowngrade` | Within one page, once the listener holds a backend config, it never receives a non-backend one. | The listener drops from `verified` to `dev-override` or `unverified`, so interactions and merges are disabled. | holds (fixed, FRA-444) |
| `CacheOnlyBackend` | The `localStorage` cache only ever holds a config built from a `/user/merchant/resolve` response. | A fallback with no merchant and no `allowedDomains` is cached. The next load within 30 s sends only that, with no fetch, so the listener is unverified even though the backend is up. | holds (fixed, FRA-444) |
| `NoWriteAfterDestroy` | After `client.destroy()`, that client never writes the store or the cache again. | A late fetch undoes `clearCache()` / `reset()`: the cache and `window.__frakSdkConfig` are back after the merchant tore the client down. | holds (fixed, FRA-448) |
| `CacheForgetsUnknown` | While the last `/user/merchant/resolve` answer is a 404, the cache holds no backend config for that page. | A merchant the backend deleted or unlinked stays cached, is sent on every load and keeps the listener `verified`, because a failed refresh keeps the cached config. | holds |

`model/expected.json` holds the status column. The check fails when a rule's result differs from it, in either direction. The three that used to break hold since the FRA-444 / FRA-448 fix.

## Run it

```sh
bun .pi/skills/sdk-merchant-config/scripts/check.ts             # the rules, ~25 s
bun .pi/skills/sdk-merchant-config/scripts/check.ts --mutants   # proof each check can fail, and that each fix is load-bearing, ~1 min
```

Both commands go through the shared runner `.pi/tla/check.ts`, which `native-event-outbox` also uses. It needs Java 11+ on `PATH`. On the first run it downloads TLC 1.7.4 to `~/.cache/frak-tla/` and checks its sha256. Add `--out <dir>` to keep TLC's output. Exit 0 means every rule matched `expected.json`.

Each broken rule prints its shortest path as numbered steps with the variables that changed. Read it, and every result, with the `/statechart` skill. It ships with the pstack plugin (`michael-denyer/pstack-claude`), not with this repo, so skip this step if you do not have it. It tells a violation as a path in plain words and, when the model passes, draws how the page moves between states. Give it `model/MerchantConfig.tla` and a config with the rule as an `INVARIANT`.

## Does my change touch the verified code?

Coverage, confirmed against the code at **sync commit `02ef48716`** (origin/dev, 2026-11-26):

| Model action | Code |
| --- | --- |
| `Start` | `setupClient` before `await createIframe`: `loadCachedConfig` (`setCacheScope`, `reset`: publishes the cache whatever its age), then `if (!isCacheFresh) void resolve(...)`. Page state `starting`: the iframe is loading and there is no client yet, so `Destroy` and `Request` cannot happen; the fetch, cache ageing and a reload can |
| `Attach` | `createIFrameFrakClient` after the iframe `load`: `loadCachedConfig` again (the same object), then `isCacheFresh ? undefined : resolve(...)`. `withCache` hands back `Start`'s request while it is in flight or once it succeeded. After a failure it returns the failure inside its 1 s backoff and retries after it. From `off` it is the React provider: both steps in one |
| `FetchOk`, `FetchFail`, `FetchNotFound` | `sdkConfigStore.resolve` → `fetchFromBackend`; any failure becomes `undefined`, and a 404 first removes the page's cache entry. A later `FetchOk` is allowed: a merchant registering back, or a 404 that was temporary |
| `Connect` | `postConnectionSetup` after `await lifecycleManager.isConnected`: the cached send when `sdkConfigStore.isResolved`. With a fetch running, setup awaits it only when nothing was sent (`fetchwait`); otherwise it returns and the merge runs detached (`merging`) |
| `Merge` | `applyFresh`: `configPromise` settles; it returns with no write and no send when `isDestroyed()` or when the fetch failed (any non-2xx, 404 included) and `sentCached`; otherwise `mergeAndSetConfig` (`setConfig`: global, then `writeCache` unless `persist: false`, which a fallback passes), then the fresh send |
| `Post`, `PostAt` | `sendChain` in `sendLifecycleConfig`, `.then(contextSent.resolve)` for the two setup sends, and the listener's `handleResolvedConfig` (synchronous up to `setContext`, so one message is one atomic apply) |
| `Request` | the `onRequest` middleware in `createIFrameFrakClient` (connected, then `await contextSent.promise`) |
| `Repush` | `setupProofFreshnessRepush`, installed after setup and stopped by `destroy` |
| `DestroyFull`, `DestroyDetach` | `destroy()`: sets `destroyed` (read by setup through `isDestroyed`, which makes `Merge` a no-op), `rpcClient.cleanup()`; the full form also runs `clearCache()` then `reset()` |
| `CacheAges`, `Reload` | `CACHE_TTL` (30 s); a navigation, which keeps `localStorage` and drops everything else |

```sh
git log --oneline 02ef48716..HEAD -- \
  sdk/core/src/config/sdkConfigStore.ts \
  sdk/core/src/config/loadCachedConfig.ts \
  sdk/core/src/clients/setupClient.ts \
  sdk/core/src/clients/createIFrameFrakClient.ts \
  apps/listener/app/module/handlers/lifecycleHandler.ts
```

Any commit listed there, or your own diff on those files, needs a look. Your change matters to the model if it changes:

- when the cache is read, trusted as fresh, written or cleared;
- when the fetch starts, or what a failed fetch produces;
- which configs `postConnectionSetup` sends, in what order, and which sends resolve `contextSent`;
- whether `handleResolvedConfig` awaits anything before `setContext`;
- what `destroy` stops.

CSS, i18n, backup pushes, proofs' contents and analytics event properties do not matter to it.

`Connect` and `Merge` already include FRA-435 (`perf(sdk/core): don't block setup on the config fetch when the cached config was sent`), which the command above lists: setup no longer awaits `configPromise` once the cached config was sent.

`Start` / `Attach` are FRA-436 (the fetch starts before the iframe loads). `Connect` and `Merge` did not change: the model has no clock, and the fetch could already settle before `Connect`.

## When the check fails

1. **Your change was meant to change behavior.** Edit the action that stands for the code you changed. Rerun. If a rule now breaks, that is the change's effect, not a modeling detail.
2. **A rule breaks that should hold.** Replay the path against the real code before you believe it. The quickest replay is a Vitest file in `sdk/core/src/clients/` that mocks only `@frak-labs/frame-connector`'s `createRpcClient`, `./transports/iframeLifecycleManager`, `../config/clientId`, `../identity/sign`, `./ssoUrlListener` and the PostHog capture client. Keep the real `sdkConfigStore` and `localStorage`, and stub `fetch` with `vi.stubGlobal`. The existing `createIFrameFrakClient.test.ts` mocks the store, so it cannot replay cache paths. Run it with `bunx vitest run <file>` from `sdk/core`. `createIFrameFrakClient.configLifecycle.test.ts` is such a file: copy its helpers for a new path. All three findings below were replayed this way.
   - **It reproduces:** it is a bug. Report the path in code words. Do not weaken the rule or narrow the model to make it pass.
   - **It does not reproduce:** the model is wrong. Find the action that allows a step the code forbids, fix it, and check it against the table above.
3. **A known finding now holds.** Someone fixed it. Confirm the fix in the code, set its rule to `holds` in `expected.json`, and update the status column above.
4. **A mutant reports `FAIL`.** Either its `find` text no longer matches the spec (the script says so), or the model lost the ability to catch that bug. Update `model/mutants.json`.

Once the model describes the code at a new commit, update the sync commit above and in the `git log` command. Do this only after you have checked each action in the coverage table against that commit. `FetchNotFound`, `Merge` and `Destroy*` were checked against the FRA-444 / FRA-448 fix; the other rows were not, so the sync commit stays `02ef48716`.

## Findings (all fixed)

All three were reproduced on the real TypeScript at the sync commit, then fixed by FRA-444 / FRA-448, which makes the replay tests in `createIFrameFrakClient.configLifecycle.test.ts` pass. The paths below are what the code did before it.

1. **`NoTrustDowngrade` (FRA-444).** A page loads with a stale cache, so it fetches. The fetch fails. The cached backend config is sent first, then `mergeAndSetConfig(undefined)` sends a fallback with `merchantId: ""` and `allowedDomains: []`, and the listener applies it last. Replayed: the listener received `["m-1", ["merchant.example.com"]]` then `["", []]`.
2. **`CacheOnlyBackend` (FRA-444).** A page with no cache fetches, and the fetch fails. The fallback is written to `localStorage` with `isResolved: true`. The next load within 30 s finds a fresh cache and sends only that fallback, with no fetch. Replayed: the cache held `{"isResolved":true,"merchantId":"","allowedDomains":[],...}`.
3. **`NoWriteAfterDestroy`.** The client connects with a fetch in flight. `destroy()` runs `clearCache()` and `reset()`. When the fetch answers, `postConnectionSetup` still calls `mergeAndSetConfig`, which rewrites the cache and `window.__frakSdkConfig` and dispatches `frak:config`. Replayed: the cache was empty after `destroy()`, then held the merchant again. The harm is small today, since it writes the right merchant back. It matters when a destroy is meant to clear state, or when the next client uses another cache scope, for example another `lang`. Starting the fetch before the iframe loads (FRA-436) adds no ordering to this path, because `destroy` needs a client and the fetch already ran concurrently with the connect.

The fix, in `applyFresh` and `mergeAndSetConfig`: return when the client is destroyed; keep the cached config when the fetch failed and it was sent; publish and send the fallback only when nothing was sent, with `setConfig(config, { persist: false })`. Keeping the cached config on failure needs one more step: a 404 removes the cache entry in `fetchFromBackend`, so a deleted merchant is dropped on the next load (`CacheForgetsUnknown`).

The mutants revert each part and check that its rule breaks:
- **`merge-after-destroy`:** no `isDestroyed()` check (`NoWriteAfterDestroy` breaks).
- **`send-fallback-after-cached-send`:** a failed fetch sends the fallback after the cached config (`NoTrustDowngrade` breaks).
- **`cache-the-fallback`:** the fallback is written to the cache (`CacheOnlyBackend` breaks).
- **`naive-fra-444-fix`:** also skipping the fallback when nothing was sent leaves a page with no cache and a failed fetch without a context (`ContextAlwaysArrives` breaks).
- **`keep-cache-on-404`:** a 404 leaves the cache entry in place (`CacheForgetsUnknown` breaks).

## What the model leaves out

- **Bounds:** 3 reloads, 3 successful fetches, 2 proof repushes, one client per page. A pass covers these bounds.
- **Assumptions:** the page origin is in the backend's `allowedDomains`, so a backend config means `verified`. Configs are compared by kind and version, not by field.
- **Not modelled:**
  - how long the iframe takes to load, and `setupClient` returning early when `createIframe` yields nothing: the fetch started in `Start` is then discarded (`resolve` writes nothing; only `mergeAndSetConfig` does), which the model shows as a page that stays in `starting`;
  - two clients alive on one page (React provider remount, `createIframe` replacing an iframe, a second `setupClient` with another `lang`), so a cache-scope change under a live client is not covered;
  - other tabs writing the same `localStorage` key, and `memoryEntry` going stale against them;
  - who started the `/resolve` fetch: `components.js` may start it before the SDK runs, and core's `takeEarlyRequest` adopts it by URL, once; the model treats it as the SDK's own fetch;
  - `withCache` beyond `Attach` reusing `Start`'s request: other `resolve` callers, and a language change between `Start` and `Attach`, which gives another cache key;
  - the handshake deadline and `waitForConnection` timing out;
  - the merge token and SSO;
  - the listener's own store persistence.
