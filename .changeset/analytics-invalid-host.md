---
"@frak-labs/core-sdk": patch
---

The SDK sends no analytics from a page on a reserved `.invalid` host. Automated npm scanners run every release in a sandbox that imitates a browser on such a host, and their runs were reaching Frak's product analytics as fake page views.
