# PostHog: replacing OpenPanel (identity, errors, events)

Status: implemented on `feat/posthog-migration`, not deployed. This file is
the spec the implementation follows; "Order after merge" lists what is left.

## Decisions

- **No posthog-js.** Measured with `bun build --minify` + `gzip -9` on
  posthog-js 1.456: `dist/module.slim` is 57 KB gz, slim + error tracking
  66 KB gz, full 133 KB gz. The listener's eager budget is 29 KB gz and it
  boots on every merchant page load. One first-party capture client
  (`createPostHogClient`, `@frak-labs/core-sdk`, ~2 KB gz) serves the SDK,
  the listener, the wallet (web + Tauri), the standalone pages and the
  business dashboard: one transport, one identity rule, one session rule.
  posthog-js can be adopted later in the wallet if flags or surveys are wanted.
- **Error tracking** sends `$exception` through that same client, with the
  `$exception_list` built by `@posthog/core/error-tracking`
  (`ErrorPropertiesBuilder`, 6 KB gz), imported lazily on the first error.
- **Person = identity group, read from the SDK JWT.** `distinct_id` of a
  logged-in user is the `identityGroupId` claim of the SDK JWT; the wallet
  goes on the person profile (`$set: { wallet }`) and stays an event
  property (`wallet`). No backend round trip, and no more `0x…` scrubbing.
  Rollout is gradual: a token minted before the claim leaves its user
  anonymous until it is renewed, at most a day later. URLs keep only their `utm_*` query parameters and lose
  their fragment: `?sso=` (wallet JWTs), `?fmt=`, `#blob=`, `#code=`,
  install proofs and `checkoutToken` never reach PostHog.
- **SDK events stay personless** (`$process_person_profile: false`,
  `distinct_id` = SDK `clientId`), with `wallet` as a property when known.
  They join the person through the listener's `$identify`. Verified in the
  dev project: personless events sent before and after the link resolve to
  the person.
- **No session replay.** No autocapture.
- **Merchant analytics on PostHog Endpoints** (PostHog's guidance for
  customer-facing queries; `/query` is ad hoc only), SQL kept in the repo and
  synced by a script.
- **History**: `services/backend/scripts/importOpenPanelHistory.ts` can
  import the ≈10k events the backend reads (since 2024) so merchant
  dashboards and explorer popularity keep their history. It is dry-run by
  default and has not been run; running it is a separate decision.
- **Projects**: `Wallet` (364280) for production stages (`prod`, or
  containing `production`, as `isProd` in `infra/utils.ts`), `Wallet (dev)`
  (376252) for every other stage, nothing without a stage (the SDK's own
  tsdown build treats no stage as `dev`).
  Source of truth: `packages/dev-tooling/src/posthog.ts`
  (`postHogProject(stage)`, `postHogDefines(stage)`).
- **Business dashboard** reports to the same project with
  `surface: "business"`: personless pageviews and exceptions.

## Capture client (`sdk/core/src/utils/analytics/postHogClient.ts`)

```ts
type PostHogClientOptions = {
    host: string; // https://e.frak.id
    token: string;
    anonymousId: () => string; // read lazily, used until identify()
    personless?: boolean; // SDK: never identify, always $process_person_profile:false
    session: { storageKey: string; get?: () => string | undefined }; // get() wins when set
    identityStorageKey?: string; // localStorage key persisting the identified id
    linkStorageKey?: string; // localStorage key of the anon -> person link record
    pageleave?: boolean; // send $pageleave on pagehide (wallet, standalone, business)
    beforeSend?: (e: PostHogEvent) => PostHogEvent | undefined;
};
type PostHogClient = {
    capture(event: string, properties?: Record<string, unknown>): void;
    capturePageview(properties?: Record<string, unknown>): void;
    register(properties: Record<string, unknown>): void; // super props, undefined deletes
    identify(distinctId: string, personProperties?: Record<string, unknown>): void;
    setPersonProperties(properties: Record<string, unknown>): void; // buffered until identified
    reset(): void;
    flush(): void;
    close(): void; // flush + detach page listeners (SDK destroy)
    readonly distinctId: string;
    readonly sessionId: string;
    readonly isIdentified: boolean;
};
```

Wire format and rules:

- `POST {host}/batch/`, `Content-Type: text/plain` (simple request, no
  preflight; verified through `e.frak.id`), body
  `{ api_key, sent_at, batch: [{ event, distinct_id, uuid, timestamp, properties }] }`.
- Flush every 2 s or at 20 events; on `visibilitychange` → hidden and on
  `pagehide`, flush once: the first body under 60 KB (bytes) with
  `keepalive: true` (the in-flight keepalive cap is 64 KB), the rest without
  it, no retry. `$pageleave` never triggers a non-keepalive flush.
- `uuid` is a UUIDv7 per event; `timestamp` is the client ISO time.
- Every URL in an event (any scheme, any property, nested ones such as
  `$exception_list` values included) keeps only `utm_*` params, no fragment, no
  credentials. Every event carries `$session_id`, `$current_url`,
  `$host`, `$pathname`, `$referrer`, `$referring_domain`, `$raw_user_agent`,
  `$screen_width`, `$screen_height`, `$viewport_width`, `$viewport_height`,
  the super properties, and `$process_person_profile: false` while not
  identified. No `$lib`: PostHog's bot filter only checks events with an
  empty, `web` or `js` `$lib`.
- Session: UUIDv7, rotated after 30 min idle or 24 h, kept in
  `sessionStorage` (`{ id, startedAt, lastActivityAt }`), in memory if storage
  throws or a write fails. Only sending an event counts as activity: reading
  `sessionId` (backend tracing headers, SDK re-pushes) does not.
- `identify(id, props)`: switches `distinctId`, persists `id` under
  `identityStorageKey`, then follows the link record (see Identity). Never
  sends anything when `personless`.
- `reset()`: forgets the identified id (storage included) and returns to
  `anonymousId()`.
- Every public method swallows its own errors: analytics never throws into
  a caller.
- Also exported (with `@ignore`): `uuidv7()` and `getStoredId(storageKey)`,
  the localStorage get-or-create id used by business and wallet-shared.

## Identity

- **Backend**: every SDK JWT mint (login, register, pairing, recovery,
  wallet merge, `/wallet/auth/sdk/generate`) goes through
  `WalletSessionOrchestrator.mintSdkJwt`, which resolves the wallet's group
  (get-or-create, as `identityContext` does) and adds `identityGroupId`
  (optional in `WalletSdkTokenDto`). A failed lookup mints the token without
  it. The SDK JWT lives a day and the wallet and listener re-mint it 2 h
  before expiry (`ensureFreshSdkSession`); the 30-day wallet JWT is only
  minted at login, so it does not carry the claim.
- **Clients** (wallet-shared) decode the SDK JWT in the session store (no
  signature check): when its `address` is the session wallet and it carries
  `identityGroupId`, `identify(identityGroupId, { wallet, session_type,
  ... })`; without it the wallet stays anonymous, and a client still
  identified as someone else is reset. Logout (session → null) calls
  `reset()`. Crashlytics `setUserId` gets the wallet. The SDK JWT also
  reaches merchant pages (`interactionToken`), which can read the group id
  the same way.
- **Anonymous ids** stay as today: wallet = install id
  (`frak_analytics_install_id`), listener = SDK `clientId` (URL param, then
  `resolved-config`), standalone = host `deviceId`.
- **Link record** (`linkStorageKey`, `frak_analytics_links`, localStorage,
  20 entries): `{ owners: { [anonId]: identifiedId }, persons: { [id]:
  hashOfLastSet } }`, set on every identifying surface (wallet, standalone,
  listener). `identify(id, props)` sends `$anon_distinct_id` only while the
  anonymous id has no owner, then records the owner; never for an id owned by
  someone else, so a shared device cannot merge user B into user A. Same
  owner (or an owned anonymous id) and same `$set` hash: no event at all (the
  listener no longer sends `$identify` on every merchant page load). Otherwise
  `$identify` with `$set` only. The owner in use is never evicted, and no
  `$anon_distinct_id` is sent when the record cannot be saved. Logout resets
  the client; identifying another wallet resets it first.
- **Known limit**: after `reset()` the anonymous id (install id, SDK
  `clientId`, host `deviceId`) is unchanged and stays merged into the first
  person it identified as, so later anonymous events of that browser still
  land on that person. A second user is never merged into it.
- **Group merges are mirrored.** After `IdentityMergeService` commits a
  merge in which a group holds a wallet, `PostHogPersonLinker` sends
  `$merge_dangerously` (anchor ← each merged wallet group) and
  `$create_alias` (anchor ← each `clientId` of a wallet-less group in the merge).
  The wallet merge flow, which owns its transaction, sends them after its
  commit. Devices still holding a token for the absorbed group identify as
  it until renewal, which lands on the merged person.
- **The one fingerprint link outside a merge is not mirrored**: the native
  SDK install handoff (`InstallCredentialOrchestrator`) adds its `clientId`
  straight to the wallet's group, so it reaches the person only through a
  later client `$identify`.

## Sessions

- `getOrCreateSessionId` and the `session_id` property are deleted.
- The SDK owns the merchant-page session (`sessionStorage` on the merchant
  origin), puts it on the iframe URL (`/listener?clientId=…&sessionId=…`)
  and on `resolved-config` (`sdkSessionId`, optional). The listener uses it as
  `$session_id` (`session: { storageKey, get }`), so the SDK and its iframe
  share a session; under an SDK that sends none, the listener keeps one
  session per tab in its own `sessionStorage`.
- The wallet and standalone pages own their session.

## Error tracking

- `captureException(error, properties)` in wallet-shared: lazily imports
  `@posthog/core/error-tracking`, builds `$exception_list` with
  `ErrorPropertiesBuilder` (coercers: DOMException, PromiseRejectionEvent,
  ErrorEvent, Error, Event, Object, String, Primitive; default stack
  parser), sets `$exception_level`, and captures `$exception` on the same
  client. Errors raised while building are swallowed (no loop).
- `recordError(err, { source, context })` keeps its signature: console in
  dev, then `captureException` with `source`, `http_status`, `error_code`,
  `release` (`APP_VERSION`) and the context. `app_error` is gone. Crashlytics
  keeps native crashes only (no JS non-fatal forwarding).
- Global `error` / `unhandledrejection` handlers are installed by
  `initAnalytics` for every surface (wallet, standalone, listener, business);
  the two hand-written ones in `apps/wallet` go. They drop `ResizeObserver
  loop*` and `Script error.`, report one message per `filename:lineno` per
  10 s, and stop at 20 per page load.
- SDK on merchant pages: no exception capture (it would collect the
  merchant's errors). `sdk_init_failed` / `sdk_iframe_handshake_failed` stay.
- Source maps: `@posthog/rollup-plugin` (`packages/dev-tooling/src/posthogSourceMaps.ts`)
  injects chunk ids, uploads hidden maps and deletes them, only when
  `POSTHOG_PERSONAL_API_KEY` is set at build time (env or `sst shell`) and the
  stage maps to a project. Releases `frak-wallet` / `frak-listener` /
  `frak-business`. The `@posthog/cli` binary is downloaded on the first
  upload, so key-less builds never fetch it.
- Backend: `captureException` for 5xx (global plugin), `distinctId` =
  `identityGroupId` when the route resolves one, `$session_id` from `x-posthog-session-id`.
  Errors are sanitised first (Drizzle query params, viem RPC URLs, any
  `token`/`key`/`secret` URL value) and capped at 10 per route and error
  name per minute. Merchant webhook errors answered `200 ko:` carry
  `responded_status: 200`.
- Tracing headers: the wallet-shared backend client sends
  `x-posthog-session-id` and `x-posthog-distinct-id`; backend CORS allows
  them.

## Events

- Event names are unchanged, except `app_error` → `$exception`.
- The listener sends no `$pageview`. The wallet sends `$pageview` on each
  resolved route and `$pageleave`; standalone pages send one `$pageview`.
- Tauri: `tauri://localhost` **and** `http(s)://tauri.localhost` URLs are
  rewritten to the public wallet origin.
- `op_profile_id`, `__deviceId`, `user_anonymous_client_id`, `__path`,
  `__referrer`, `session_id` disappear.

## Backend

- `posthog-node` singleton (no-op without `POSTHOG_HOST` or `POSTHOG_TOKEN`),
  flushed on shutdown. Env, all set by infra from
  `packages/dev-tooling/src/posthog.ts`: `POSTHOG_HOST`
  (`https://eu.i.posthog.com`), `POSTHOG_TOKEN`, `POSTHOG_API_HOST`
  (`https://eu.posthog.com`), `POSTHOG_PROJECT_ID`,
  `POSTHOG_PERSONAL_API_KEY` (secret; empty = merchant analytics degrade to
  empty and `posthog_endpoint_failure_total{kind="config"}` counts it).
- `productEvents.track(name, groupId, props)` keeps its signature and sends
  on the group's person; a `null` group sends personless under
  `distinct_id: "backend"`.
- Merchant analytics (`CampaignOverviewOrchestrator.getAnalytics`,
  `ExplorerOrchestrator` card views) read PostHog Endpoints; response
  schemas are unchanged. Device split uses `$device_type`, which PostHog's
  "User Agent Populator" transformation derives from `$raw_user_agent`
  (enabled in 364280); "ambassadors" is `uniq(person_id)`. Per-attempt
  timeout 8 s (explorer 5 s); an explorer failure keeps the last good map
  and retries after 5 min.
- Scripts (all dry-run unless `--apply`): endpoint sync, OpenPanel history
  import.

## Order after merge

1. Create a PostHog personal API key (scopes: endpoint read/write, insight
   variable read/write, error tracking write, project read), set it as the
   `POSTHOG_PERSONAL_API_KEY` SST secret per stage, and run the endpoint sync
   for 364280 (the variables and both endpoints already exist in 376252).
   Check that 376252 has the User Agent Populator and bot filter
   transformations 364280 has.
2. Deploy backend, then apps, then release the SDK (changeset).
3. Decide whether to run the OpenPanel history import.
4. Stop and delete the OpenPanel deployment once old SDK traffic is
   negligible (it lives outside this repo).
