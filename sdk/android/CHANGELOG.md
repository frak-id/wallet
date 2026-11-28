# Changelog

All notable changes to the Frak Android SDK (`id.frak.sdk:core` and `id.frak.sdk:ui`) are
documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Add entries under `[Unreleased]` as you work. The release commit promotes `[Unreleased]` to the
version it cuts, in the same commit that moves `frak.sdk.version`; `bun run check:native-versions`
fails when the version being released has no section here, and
`.github/workflows/release-android-sdk.yml` publishes that section as the GitHub release body.

Both artifacts ship in lockstep behind a `strictly` constraint and share this file. iOS versions
independently — see [`../ios/CHANGELOG.md`](../ios/CHANGELOG.md).

## [Unreleased]

### Changed

- **The `best` reward the server picks leaves out subscription plans** unless the request opts in
  with `plans=1`, which this SDK does not send, so `best.formatted` stays a reward you can show as
  is. Fields this SDK does not know about, such as a campaign's `subscription` block or `upTo` on
  `best`, are ignored and covered by a decoder test.

### Fixed

- **A share link now always carries its attribution parameters, even when the merchant's URL spells
  them in another case.** A merchant URL such as `?UTM_SOURCE=newsletter` used to suppress
  `utm_source=frak`, leaving the shared link unattributed in analytics that read lowercase keys.
  The merchant's own parameter is kept and the lowercase one is added next to it.
- **A percent-encoded parameter name is read by what it means.** `?f%43tx=…` is `fCtx` and
  `?utm%5Fsource=…` is `utm_source`, as browsers read them. An inbound referral in such a link was
  missed, a stale one was kept next to the new `fCtx`, and a merchant's `utm_source` gained a second
  `utm_source=frak`. The merchant's spelling is still written back unchanged.

## [1.0.0] - 2026-09-08

### Changed

- **First stable release.** From this version the public surface of `id.frak.sdk:core` and
  `id.frak.sdk:ui` follows semantic versioning — a breaking change takes a new major. The one
  behaviour change below lands with it.

- **Blocking a `*Async` future from the main thread now throws instead of deadlocking.** The twins
  complete on the main thread so `thenAccept`/`whenComplete` can touch views, which made
  `get()`/`join()` from that same thread unanswerable — it hung until Android's ANR watchdog killed
  the app. Those three methods now fail immediately with an `IllegalStateException` naming the fix.
  Nothing changes for callback-style use; move the `get()`/`join()` call to a background thread.

### Fixed

- **`id.frak.sdk:ui` now publishes Compose on the compile classpath.** `FrakSharing.Builder`'s
  `@Composable build()` overload takes a `Composer`, so Compose is part of this artifact's public
  surface, but the dependency was `implementation`-scoped and reached consumers as runtime-only.

## [1.0.0-beta.3] - 2026-09-04

### Added

- **`SharingRequest.shareTitle`, `shareText` and `shareImageUrl`**, also on the `Builder`, as
  per-call overrides for the OS share sheet's copy. They take precedence over the sharing page's
  own copy and your merchant-level defaults. `shareImageUrl` is accepted for API symmetry with
  iOS and has no effect: Android's chooser ships no preview image.

### Changed

- **The OS chooser now carries a message, not a bare link.** `ACTION_SEND` used to send only the
  tracking URL. It now puts the resolved text above the link in `EXTRA_TEXT` and the title in
  `EXTRA_SUBJECT`, so mail clients get a subject and messaging apps get a sentence. When the
  sharing page never loads, the copy resolves locally: the per-call override, then the first
  product's title, then a bundled English or French default keyed on `FrakMetadata.name`.

### Fixed

- **The install code no longer lands on the clipboard unmarked.** The install page wrote it too,
  and that plain write landed after the SDK's `EXTRA_IS_SENSITIVE` one, so the code showed in the
  system paste preview. The install URL now carries `clip=host`, telling the page the SDK owns
  the clipboard. An older wallet page ignores it and behaves as before.

## [1.0.0-beta.2] - 2026-08-14

### Added

- **`FrakSharing.Builder.language(tag)`** forwards a BCP 47 language tag to the sharing page as
  `?lng=`, defaulting to the device locale. The sheet latches the tag it warmed on, so a tag that
  differs between warm-up and tap costs the warm view rather than the language.
- **`RewardTier.Unknown(minValue, maxValue)`.** A tier band whose payout shape the binary does not
  recognise now degrades to this arm instead of failing the entire `rewards.best` call. Absent or
  not-an-object degrades; a malformed object still throws.

### Changed

- **Breaking: `FrakError.BackingOff` carries `retryAfterSeconds: Double`** instead of
  `retryAfterMillis: Long`, matching `FrakError.Server` beside it and iOS's `TimeInterval`. `Double`
  because the minimum delay is 1s and jitter halves it, so sub-second values are real and integral
  seconds would publish them as `0`.
- **`FrakSharing.Builder.heightFraction` clamps and logs instead of throwing.** A layout number must
  not crash the merchant's app; both platforms already clamped at render.
- **The sharing sheet window uses `WindowCompat.enableEdgeToEdge`**, replacing three setters
  deprecated in API 35. This also sets `layoutInDisplayCutoutMode` and disables status/navigation bar
  contrast enforcement on API 29+, so layout changes on notched devices.
- **`:frak-sdk-ui` declares `androidx.core` 1.18.0 explicitly**, adding one runtime line to the `ui`
  POM. It was already in the resolved graph via `androidx.activity`, so no merchant's resolution
  changes. `:frak-sdk`'s POM is untouched and still declares only `kotlinx-coroutines-core` and
  `kotlin-stdlib`.
- androidx.webkit 1.16.0 → 1.17.0 and androidx.annotation 1.9.1 → 1.10.0. Both are `implementation`,
  so neither reaches a merchant's compile classpath.

## [1.0.0-beta.1] - 2026-08-13

First published release of `id.frak.sdk:core` and `id.frak.sdk:ui` on Maven Central. Nothing consumes
it yet, so the ABI is nominally frozen and practically still moving — see the breaking changes above.

### Added

- **`id.frak.sdk:core`** — UI-free and headlessly testable. `Frak.initialize`, anonymous identity and
  proof signing, the FrakContext v2 codec, inbound `fCtx` capture including warm starts, tracking over
  a durable queue, `config.resolve`, `tracking.purchase` and `rewards.best`.
- **`id.frak.sdk:ui`** — the sharing sheet behind `FrakSharing.Builder`, callable from XML, Java and
  Compose, hosted in a `ComponentDialog`, plus the wallet install handoff.
