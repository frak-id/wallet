---
"@frak-labs/core-sdk": patch
---

`createIframe` adopts the listener iframe the `components.js` shim started, once, when it points at the same wallet origin, instead of removing it and loading a second one. The boot observations and their stoppers now live on `window.__frakIframeBoot`, so the shim and the loader bundles share them.
