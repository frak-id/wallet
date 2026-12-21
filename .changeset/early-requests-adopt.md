---
"@frak-labs/core-sdk": patch
---

On a page that names its merchant, the SDK now picks up the merchant lookup and the reward estimate that the `components.js` script has already started, instead of sending them again. The share button shows its reward sooner, and each cold visit still makes one request of each kind.
