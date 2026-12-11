---
"@frak-labs/components": patch
---

The `components.js` shim starts the listener iframe itself when `window.FrakSetup.config` is set and the page has finished parsing, so the listener boots while `loader.js` downloads instead of after it. The shim is now an IIFE.
