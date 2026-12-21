---
"@frak-labs/components": patch
---

On a page that names its merchant, the share button shows its reward sooner. The `components.js` shim now starts the reward and config requests, and downloads the share button's files, while `loader.js` is still on its way, instead of after it arrives. A page that does not name its merchant loads exactly as before. The shim is now an IIFE, so none of its names reach the page.
