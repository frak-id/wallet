---
"@frak-labs/core-sdk": minor
---

A merchant lookup that fails no longer replaces the merchant config the SDK already sent, and its placeholder config is no longer cached, so the next page load retries the lookup instead of trusting it. A lookup answering 404 drops the cached config for that domain, so a merchant the backend no longer knows is dropped by the next page load at the latest. A client that was destroyed while its merchant lookup was still running no longer restores the config afterwards. `sdkConfigStore.setConfig` accepts `{ persist: false }` to publish a config without caching it.
