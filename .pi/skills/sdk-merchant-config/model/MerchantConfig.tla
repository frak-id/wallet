--------------------------- MODULE MerchantConfig ---------------------------
(* One merchant page's config lifecycle, across reloads that share localStorage:  *)
(* sdk/core/src/config/sdkConfigStore.ts, config/loadCachedConfig.ts,              *)
(* clients/setupClient.ts, clients/createIFrameFrakClient.ts (postConnectionSetup, *)
(* sendLifecycleConfig, destroy, setupProofFreshnessRepush), and the listener's   *)
(* handleResolvedConfig. ../SKILL.md maps every action and lists what is left out. *)
EXTENDS Naturals, Sequences

CONSTANTS MaxReloads, MaxFetchOk, MaxRepush

Nothing  == [k |-> "none", v |-> 0]      \* no cache entry / no listener context
Empty    == [k |-> "empty", v |-> 0]     \* freshEmptyConfig(): isResolved false
Fallback == [k |-> "fallback", v |-> 0]  \* mergeAndSetConfig(undefined): isResolved, no allowedDomains
Backend(n) == [k |-> "backend", v |-> n] \* built from a /user/merchant/resolve response

VARIABLES
    lsCfg, lsFresh, \* localStorage "frak-config-cache:<domain>:<lang>" and whether it is under CACHE_TTL
    glob,           \* window.__frakSdkConfig
    page,           \* "off" | "starting" (setupClient, iframe loading, no client yet) | "connecting" | "fetchwait"
                    \* | "merging" (setup done, fresh merge pending) | "done"
    fetch,          \* configPromise: "none" (not started) | "inflight" | "ok" | "fail" | "notfound"
    fetchOks,       \* successful /resolve responses so far; each one is a newer backend config
    gone,           \* the last /resolve answer was a 404: the backend does not know this merchant
    sentCached,     \* postConnectionSetup sent the cached config (Merge keeps it when the fetch fails)
    chain,          \* sendChain: queued resolved-config posts, oldest first
    ctxSent,        \* contextSent resolved
    lctx,           \* listener's resolvingContextStore context (last write wins)
    destroyed,      \* destroy() ran
    detached,       \* rpcClient.cleanup() ran: posts and `connected` no longer cross
    repushes, reloads,
    \* ghosts: what the rules are about, never read by an action's guard
    downgraded, writeAfterDestroy, earlyRequest

vars == << lsCfg, lsFresh, glob, page, fetch, fetchOks, gone, sentCached, chain, ctxSent, lctx,
           destroyed, detached, repushes, reloads, downgraded, writeAfterDestroy, earlyRequest >>

pageVars == << glob, page, fetch, sentCached, chain, ctxSent, lctx, destroyed, detached, repushes >>
ghosts == << downgraded, writeAfterDestroy, earlyRequest >>

Init ==
    /\ lsCfg \in {Nothing, Backend(0)}
    /\ lsFresh \in BOOLEAN
    /\ glob = Empty
    /\ page = "off"
    /\ fetch = "none"
    /\ fetchOks = 0
    /\ gone = FALSE
    /\ sentCached = FALSE
    /\ chain = << >>
    /\ ctxSent = FALSE
    /\ lctx = Nothing
    /\ destroyed = FALSE
    /\ detached = FALSE
    /\ repushes = 0
    /\ reloads = 0
    /\ downgraded = FALSE
    /\ writeAfterDestroy = FALSE
    /\ earlyRequest = FALSE

Send(cfg, resolves) == chain' = Append(chain, [cfg |-> cfg, resolves |-> resolves])

-----------------------------------------------------------------------------
CacheFresh == lsCfg # Nothing /\ lsFresh

(* setupClient before the iframe loads: loadCachedConfig (setCacheScope + reset: publish *)
(* the cache whatever its age), then start the fetch unless the cache is fresh. There is *)
(* no client yet, so Destroy and Request cannot happen.                                  *)
Start ==
    /\ page = "off"
    /\ glob' = IF lsCfg = Nothing THEN Empty ELSE lsCfg
    /\ fetch' = IF CacheFresh THEN "none" ELSE "inflight"
    /\ page' = "starting"
    /\ UNCHANGED << lsCfg, lsFresh, fetchOks, gone, sentCached, chain, ctxSent, lctx, destroyed,
                    detached, repushes, reloads, ghosts >>

(* createIFrameFrakClient once the iframe has loaded: loadCachedConfig again (the same  *)
(* object), then resolve() unless the cache is fresh. withCache reuses Start's request   *)
(* in flight or after success; after a failure it either backs off (keeps the failure)  *)
(* or retries. From "off" it is the React provider, which never calls setupClient.      *)
Attach ==
    /\ page \in {"off", "starting"}
    /\ glob' = IF lsCfg = Nothing THEN Empty ELSE lsCfg
    /\ fetch' \in CASE CacheFresh \/ fetch \in {"inflight", "ok"} -> {fetch}
                  [] fetch = "none" -> {"inflight"}
                  [] OTHER -> {fetch, "inflight"}
    /\ page' = "connecting"
    /\ UNCHANGED << lsCfg, lsFresh, fetchOks, gone, sentCached, chain, ctxSent, lctx, destroyed,
                    detached, repushes, reloads, ghosts >>

(* fetchFromBackend answers. *)
FetchOk ==
    /\ fetch = "inflight" /\ fetchOks < MaxFetchOk
    /\ fetch' = "ok"
    /\ fetchOks' = fetchOks + 1
    /\ gone' = FALSE
    /\ UNCHANGED << lsCfg, lsFresh, glob, page, sentCached, chain, ctxSent, lctx, destroyed,
                    detached, repushes, reloads, ghosts >>

(* Network error or a non-2xx other than 404: resolve() catches and yields undefined. *)
FetchFail ==
    /\ fetch = "inflight"
    /\ fetch' = "fail"
    /\ UNCHANGED << lsCfg, lsFresh, glob, page, fetchOks, gone, sentCached, chain, ctxSent, lctx,
                    destroyed, detached, repushes, reloads, ghosts >>

(* 404: fetchFromBackend removes this page's cache entry, then resolve() yields undefined. *)
FetchNotFound ==
    /\ fetch = "inflight"
    /\ fetch' = "notfound"
    /\ gone' = TRUE
    /\ lsCfg' = Nothing
    /\ UNCHANGED << lsFresh, glob, page, fetchOks, sentCached, chain, ctxSent, lctx,
                    destroyed, detached, repushes, reloads, ghosts >>

(* postConnectionSetup after `await lifecycleManager.isConnected`: send the cached *)
(* config when the store is resolved. A running fetch is awaited only when nothing  *)
(* was sent; otherwise setup returns and the merge lands later.                   *)
Connect ==
    /\ page = "connecting" /\ ~detached
    /\ IF glob.k # "empty" THEN Send(glob, TRUE) ELSE UNCHANGED chain
    /\ sentCached' = (glob.k # "empty")
    /\ page' = CASE fetch = "none" -> "done"
                  [] glob.k # "empty" -> "merging"
                  [] OTHER -> "fetchwait"
    /\ UNCHANGED << lsCfg, lsFresh, glob, fetch, fetchOks, gone, ctxSent, lctx, destroyed, detached,
                    repushes, reloads, ghosts >>

(* applyFresh once configPromise settles. It returns without touching anything when the *)
(* client was destroyed (isDestroyed), or when the fetch failed and the cached config   *)
(* was already sent. Otherwise mergeAndSetConfig → sdkConfigStore.setConfig publishes   *)
(* the global, and caches it only for a backend response (a fallback is never cached),  *)
(* then sendLifecycleConfig.                                                           *)
Merge ==
    /\ page \in {"fetchwait", "merging"} /\ fetch \in {"ok", "fail", "notfound"}
    /\ page' = "done"
    /\ LET stop == destroyed
           keep == fetch # "ok" /\ sentCached
           cfg  == IF fetch = "ok" THEN Backend(fetchOks) ELSE Fallback
       IN IF stop \/ keep
          THEN UNCHANGED << glob, lsCfg, lsFresh, chain, writeAfterDestroy >>
          ELSE /\ glob' = cfg
               /\ IF fetch = "ok" THEN lsCfg' = cfg /\ lsFresh' = TRUE
                  ELSE UNCHANGED << lsCfg, lsFresh >>
               /\ Send(cfg, TRUE)
               /\ writeAfterDestroy' = (writeAfterDestroy \/ destroyed)
    /\ UNCHANGED << fetch, fetchOks, gone, sentCached, ctxSent, lctx, destroyed, detached, repushes,
                    reloads, downgraded, earlyRequest >>

(* sendChain step: buildSdkIdentity, rpcClient.sendLifecycle, then .then(contextSent.resolve) *)
(* for the setup sends. The listener applies it synchronously (handleResolvedConfig).        *)
PostAt(i) ==
    /\ LET m == chain[i]
       IN /\ IF detached
             THEN UNCHANGED << lctx, downgraded >>
             ELSE /\ lctx' = m.cfg
                  /\ downgraded' = (downgraded \/ (lctx.k = "backend" /\ m.cfg.k # "backend"))
          /\ ctxSent' = (ctxSent \/ m.resolves)
    /\ chain' = SubSeq(chain, 1, i - 1) \o SubSeq(chain, i + 1, Len(chain))
    /\ UNCHANGED << lsCfg, lsFresh, glob, page, fetch, fetchOks, gone, sentCached, destroyed,
                    detached, repushes, reloads, writeAfterDestroy, earlyRequest >>

\* Oldest first: each send is chained onto the previous one.
Post == chain # << >> /\ PostAt(1)

(* An RPC request passes the client middleware: connected, then `await contextSent`. *)
Request ==
    /\ page \in {"fetchwait", "merging", "done"} /\ ~detached /\ ctxSent
    /\ earlyRequest' = (earlyRequest \/ lctx = Nothing)
    /\ UNCHANGED << lsCfg, lsFresh, glob, page, fetch, fetchOks, gone, sentCached, chain, ctxSent,
                    lctx, destroyed, detached, repushes, reloads, downgraded, writeAfterDestroy >>

(* setupProofFreshnessRepush, installed once setup returns, stopped by destroy. *)
Repush ==
    /\ page \in {"merging", "done"} /\ ~destroyed /\ glob.k # "empty" /\ repushes < MaxRepush
    /\ Send(glob, FALSE)
    /\ repushes' = repushes + 1
    /\ UNCHANGED << lsCfg, lsFresh, glob, page, fetch, fetchOks, gone, sentCached, ctxSent, lctx,
                    destroyed, detached, reloads, ghosts >>

(* client.destroy(): cleanup; the full form also clearCache() then reset(), which finds *)
(* no cache and publishes an empty config.                                              *)
Destroy(full) ==
    /\ page \notin {"off", "starting"} /\ ~destroyed
    /\ destroyed' = TRUE
    /\ detached' = TRUE
    /\ IF full
       THEN lsCfg' = Nothing /\ glob' = Empty
       ELSE UNCHANGED << lsCfg, glob >>
    /\ UNCHANGED << lsFresh, page, fetch, fetchOks, gone, sentCached, chain, ctxSent, lctx,
                    repushes, reloads, ghosts >>

(* CACHE_TTL (30 s) passes. *)
CacheAges ==
    /\ lsCfg # Nothing /\ lsFresh
    /\ lsFresh' = FALSE
    /\ UNCHANGED << lsCfg, glob, page, fetch, fetchOks, gone, sentCached, chain, ctxSent, lctx,
                    destroyed, detached, repushes, reloads, ghosts >>

(* The visitor navigates or reloads: page memory and the iframe are gone, localStorage stays. *)
Reload ==
    /\ page # "off" /\ reloads < MaxReloads
    /\ reloads' = reloads + 1
    /\ glob' = Empty
    /\ page' = "off"
    /\ fetch' = "none"
    /\ sentCached' = FALSE
    /\ chain' = << >>
    /\ ctxSent' = FALSE
    /\ lctx' = Nothing
    /\ destroyed' = FALSE
    /\ detached' = FALSE
    /\ repushes' = 0
    /\ UNCHANGED << lsCfg, lsFresh, fetchOks, gone, ghosts >>

DestroyFull == Destroy(TRUE)
DestroyDetach == Destroy(FALSE)

Next ==
    \/ Start \/ Attach \/ FetchOk \/ FetchFail \/ FetchNotFound \/ Connect \/ Merge \/ Post
    \/ Request \/ Repush \/ DestroyFull \/ DestroyDetach \/ CacheAges \/ Reload

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
(* The rules. ../SKILL.md states each one and the harm in plain words. *)

NoTrustDowngrade == ~downgraded

CacheOnlyBackend == lsCfg.k \in {"none", "backend"}

CacheForgetsUnknown == gone => lsCfg.k # "backend"

Settled == page \in {"merging", "done"} /\ chain = << >> /\ ~detached

ListenerEndsOnLatest == (Settled /\ glob.k # "empty") => lctx = glob

ContextAlwaysArrives == Settled => ctxSent

NoRequestBeforeContext == ~earlyRequest

NoWriteAfterDestroy == ~writeAfterDestroy
=============================================================================
