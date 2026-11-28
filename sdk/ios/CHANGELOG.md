# Changelog

All notable changes to the Frak iOS SDK (`FrakSDK` and `FrakSDKUI`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Add entries under `[Unreleased]` as you work. The release commit promotes `[Unreleased]` to the
version it cuts, in the same commit that moves `FrakSDKVersion.current`; `bun run
check:native-versions` fails when the version being released has no section here, and
`.github/workflows/release-ios-sdk.yml` publishes that section as the GitHub release body.

This file ships in the SwiftPM mirror payload, so it is merchant-facing. Android versions
independently — see [`../android/CHANGELOG.md`](../android/CHANGELOG.md).

## [Unreleased]

### Changed

- **The `best` reward the server picks leaves out subscription plans** unless the request opts in
  with `plans=1`, which this SDK does not send, so `best.formatted` stays a reward you can show as
  is. Fields this SDK does not know about, such as a campaign's `subscription` block or `upTo` on
  `best`, are ignored and covered by a decoder test.

### Fixed

- **Reopening the sharing sheet right after swiping it away shows the page at once.** The reopened
  sheet got a web view that was no longer on screen, so the page could not report itself ready and
  the SDK rebuilt the web view: 1.4 to 3.4 seconds to the page instead of well under one.
- **Reopening the sharing sheet right after swiping it away no longer leaves it empty.** SwiftUI
  reports a swiped sheet's dismissal a second time when its animation ends; a share opened in that
  half second was closed by the late report, and its sheet came up blank. A dismissal now only
  closes a session whose sheet had appeared.
- **The share preview image is fetched when the sheet opens.** `shareImageURL`, or the image of
  the product the sheet selects, was only fetched when the user tapped Share, and had 0.3 seconds
  to arrive before the system share sheet opened without it. It is now fetched as soon as the sheet
  is presented.
- **A share preview image behind a redirect now shows.** The image fetch refused every redirect,
  so an image URL answering 3xx (a CDN short link, a resizing proxy) never reached the share sheet.
  Redirects are now followed while each hop is https and not a local or private address.
- **The sharing sheet no longer opens the system share sheet on its own.** When the hosted page
  was slow to report itself ready, the sheet reloaded it and then gave the reload only 1 second, less
  than a full page load takes, so it fell back to the system share sheet over a page that was about to
  appear. The reload now gets the full page-load budget.
- **A share tapped while the sharing page is still loading no longer falls back.** The page had
  2 seconds from the tap to load and report itself ready, but it needs up to 2 more seconds after
  loading to start, so on a slow device or network the sheet gave up on a working page and opened
  the system share sheet. Loading still has 2 seconds; starting now gets 3 seconds of its own.
- **The sharing page no longer appears under the system share sheet it fell back to.** When the
  sheet fell back, the page it had given up on kept loading and showed up behind the system share
  sheet, two share screens at once. The sheet now keeps its placeholder until it closes.
- **Share links always carry a lowercase `utm_source`.** A merchant URL that already had an
  upper-case `UTM_SOURCE` was shared without `utm_source=frak`, so analytics reading the lowercase key
  saw the link as unattributed. Attribution parameters are now added unless the exact lowercase key is
  present; the merchant's own `UTM_SOURCE` is left untouched.
- **A percent-encoded parameter name is read by what it means.** `?f%43tx=…` is `fCtx` and
  `?utm%5Fsource=…` is `utm_source`, as browsers read them. An inbound referral in such a link was
  missed, a stale one was kept next to the new `fCtx`, and a merchant's `utm_source` gained a second
  `utm_source=frak`. The merchant's spelling is still written back unchanged.
- **Identity proofs are stamped with the server's clock.** An iPhone whose clock ran more than
  60 s fast had every install and merge proof rejected; the SDK now corrects for the offset it sees
  in the backend's `Date` header. A device that is 30 s or more off logs one warning.

## [1.0.0] - 2026-09-08

### Changed

- **First stable release.** No API or behaviour change since `1.0.0-beta.3`; the beta line is
  promoted as it stands. From this version the public surface of `FrakSDK` and `FrakSDKUI` follows
  semantic versioning — a breaking change takes a new major.

## [1.0.0-beta.3] - 2026-09-04

### Added

- **`SharingRequest.shareTitle`, `shareText` and `shareImageURL`**, as defaulted `init`
  parameters, for per-call overrides of the OS share sheet's copy and preview image. They take
  precedence over the sharing page's own copy and your merchant-level defaults. `shareImageURL`
  must be `https`; it is fetched under a 2 MB cap and a tap deadline, and a preview that does not
  arrive in time is dropped while the share still goes out with its link and attribution.

### Changed

- **The OS share sheet now carries rich metadata.** The link is handed over through
  `LPLinkMetadata` with the title and the preview image as its icon, and the message body rides
  as a separate activity item, so mail gets a subject, messages get a sentence, and the chooser
  draws a preview tile. When the sharing page never loads, the copy resolves locally: the
  per-call override, then the first product's title, then a bundled English or French default
  keyed on `FrakMetadata.name`.

### Fixed

- **A share no longer opens a permanently blank sheet.** WebKit can reclaim the sharing web
  view's content process while it sits off-screen, and does so without calling
  `webViewWebContentProcessDidTerminate`, so the view kept reporting a finished document that no
  longer existed. The sheet now waits for the page's own signal rather than the engine's, and
  replaces the web view — a reload cannot revive a reclaimed process. A share that still cannot
  reach the page falls through to the OS share sheet, which keeps the link, the attribution and
  the rich preview.

- **Engine recovery no longer leaks the replaced web view.** Swapping in a fresh engine left
  the dead one delegate-bound to the live session: a retry booked before the swap could fire on
  it and report the page unavailable over an engine that was loading fine, and its processes
  were never released. The replaced view is now fully retired, and the pool keeps its warm URL
  so the share after a recovery activates warm instead of cold-loading.

- **A large preview image no longer forfeits the share sheet's thumbnail.** The preview fetch
  read the response one byte per await, so an image near the 2 MB cap burned the tap deadline
  on scheduler churn and shipped no preview at all. The body is now fetched in one read, under
  the same timeout, size cap and content-type checks.

- **The install code no longer lands on the pasteboard unprotected.** The install page wrote it
  too, and that plain write landed after the SDK's `localOnly` + `expirationDate` one, replacing
  it. The install URL now carries `clip=host`, telling the page the SDK owns the pasteboard. An
  older wallet page ignores it and behaves as before.

## [1.0.0-beta.2] - 2026-08-14

### Added

- **`FrakSharingConfiguration.language`** forwards a BCP 47 language tag to the sharing page as
  `?lng=`, defaulting to the device locale. The sheet latches the tag it warmed on, so a tag that
  differs between warm-up and tap costs the warm view rather than the language.
- **`RewardRequest`**, so `rewards.best(_:forceRefresh:)` takes a request value rather than four
  defaulted parameters. `products` is a non-optional list sent as absent when empty.
- **`RewardTier.unknown(minValue:maxValue:)`.** A tier band whose payout shape the binary does not
  recognise now degrades to this case instead of failing the entire `rewards.best` call. Absent or
  not-an-object degrades; a malformed object still throws.

### Changed

- **Breaking: `RewardsAPI.best` takes a `RewardRequest`.** Call sites passing the four separate
  arguments must build a `RewardRequest` instead.
- **`FrakLogSink.log` is now `throws`.** A merchant sink that failed previously had no legal way out
  and took the host process down. Existing conformers pay nothing: Swift satisfies a throwing
  requirement with a non-throwing witness.

### Fixed

- **The UIKit sharing host reports a result when the merchant pops the screen.** It reported through
  `presentationControllerDidDismiss`, which fires only for the user's own swipe, so a screen
  dismissed under a live sheet produced no result at all. Now reported from `viewDidDisappear`,
  guarded so the share chooser and store sheet — which cover the sheet rather than dismiss it — do
  not report a session that is still running.
- **`Frak.resetAnonymousId` reports what actually happened.** The underlying delete was an unchecked
  write that returned `true` unconditionally; it now reads back and reports whether the key is gone.

## [1.0.0-beta.1] - 2026-08-13

First published release of `FrakSDK` and `FrakSDKUI` on the SwiftPM mirror
([`frak-id/frak-ios-sdk`](https://github.com/frak-id/frak-ios-sdk)). Nothing consumes it yet, so the
API is nominally frozen and practically still moving — see the breaking changes above.

This is a prerelease, so it has to be pinned with `exact:`. A `from:` bound rolls forward across
later betas, and `from: "1.0.0"` does not resolve a prerelease tag at all.

### Added

- **`FrakSDK`** — UI-free and headlessly testable. `Frak.initialize`, anonymous identity and proof
  signing, the FrakContext v2 codec, inbound `fCtx` capture including warm starts, tracking over a
  durable queue, `config.resolve`, `tracking.purchase` and `rewards.best`.
- **`FrakSDKUI`** — the sharing sheet, with SwiftUI and UIKit entry points, plus the wallet install
  handoff.

### Notes

- `Package.swift` is `swift-tools-version: 6.0` with `.swiftLanguageMode(.v6)` on every target, so a
  merchant's own build gets the same strict concurrency CI does. That puts a hard Xcode 16 floor on
  resolving this package.
