---
"@frak-labs/core-sdk": patch
---

When a page sets `metadata.merchantId` to a UUID and nothing else identifies the merchant yet, `setupClient` starts the rewards request with it instead of waiting for the merchant lookup, so the share button can show its reward sooner on the first visit. Components still show the rewards of the merchant the lookup returns.
