---
"@frak-labs/core-sdk": minor
"@frak-labs/react-sdk": patch
"@frak-labs/components": patch
---

The SDK now sends its analytics events to Frak's PostHog project instead of OpenPanel, through a small built-in client (no `posthog-js`, no `@openpanel/web` dependency, no cookie). Events stay anonymous: they are keyed on the SDK client id, never tied to a person profile on the merchant page, and carry `sdk_version`, `merchant_id`, `domain` and, once connected, the user's `wallet`. The merchant page keeps one analytics session in `sessionStorage`, shared with the wallet iframe through a `sessionId` parameter on the listener URL and `sdkSessionId` on `resolved-config`. No exception or page view is collected on the merchant page.

`FrakClient.openPanel` is replaced by `FrakClient.analytics` (`SdkAnalytics`: `capture`, `register`, `flush`, `distinctId`, `sessionId`); on the CDN build, `window.FrakSetup.client.openPanel` is gone the same way. `trackEvent(client, event, properties)` is called as before with a `FrakClient` and now reads `client.analytics`: its first parameter is typed `Pick<FrakClient, "analytics">`, so a hand-built `{ openPanel }` object no longer type-checks. `createSdkOpenPanel` and `createPostHogMirror` are removed; `getSdkAnalytics()` returns the page's analytics client. `destroy()` releases it, and the last client destroyed on a page flushes and detaches it.

Every URL an event carries (page URL, referrer, or any URL inside a property) keeps only its `utm_*` query parameters: every other parameter, the fragment and any credentials are dropped before sending. `createPostHogClient` and `getStoredId` are exported for Frak's own apps; they are not part of the documented API and may change in any release.

`minor` on `core-sdk` despite the removals: `openPanel` exposed a third-party client so the SDK could send its own events, and nothing outside Frak's packages had a reason to call it; the documented actions and components are unchanged, and `trackEvent` keeps its call shape. An integrator who did read `client.openPanel` should switch to `client.analytics`.
