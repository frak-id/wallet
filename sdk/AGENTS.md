# sdk/ — Compass

Public SDK surface. Dual output (NPM `dist/` + CDN `cdn/`). Build order is **strict**: `rpc → core → {react, components}`. `build:sdk` gets it from the `workspace:*` dependencies through `bun run --filter`, which starts `legacy` alongside `rpc`, then runs `react` and `components` in parallel once `core` is done; a package missing that dependency would race its upstream `dist`. A failed package does not stop its dependents: they build against the stale upstream `dist` and print "Done", so read the first error, not the last line. The exit code is still non-zero. Linked via Changesets: `frame-connector`, `core-sdk`, `react-sdk`.

`android/` and `ios/` are **native SDKs, not npm packages** — different toolchains, different registries, different release train. They are excluded from `build:sdk`, biome, knip and Changesets. See the section at the bottom.

## Package Graph

```
@frak-labs/frame-connector (packages/rpc) ─── RPC foundation
           │
@frak-labs/core-sdk         ─── actions, clients, bundle
           │              ╲
@frak-labs/react-sdk      @frak-labs/components (Preact, Web Components)

@frak-labs/nexus-sdk (legacy) ─── retired, detached, ships inert stubs
```

## Build System (tsdown / Rolldown)

- **NPM**: `{ format: ["esm", "cjs"], outDir: "dist", dts: true }`
- **CDN**: `{ format: "iife", globalName: "FrakSDK", outDir: "cdn", deps: { alwaysBundle: [/.*/] } }` — fully self-contained bundle. `sdk/legacy` is the exception: it emits its `NexusSDK` global to `dist/bundle`, so a `sdk/*/cdn` glob misses it. That path stays registered in `check:es-output`.
- **`sdk/components/cdn/components.js` embeds its own package version** (`process.env.SDK_VERSION`, from `package.json` via `tsdown.shared.ts`, which the shim's own `tsdown.config.shim.ts` and the loader's `tsdown.config.ts` share; same pattern as `sdk/core`) so it always jumps straight to the exact jsDelivr release instead of a floating tag. Merchants load this file from `sdk.frak.id`/`sdk-dev.frak.id` (`infra/sdk-pointer.ts`), a first-party pointer with a 5-minute cache in front of it, not jsDelivr directly — every integration keeps an `onerror` fallback to jsDelivr's floating tag in case the pointer is ever unreachable.
- **`development` export condition**: apps in this monorepo consume `src/index.ts` directly (no rebuild in dev loop)
- **`.d.ts` comes from oxc, not tsc, in `packages/rpc`, `sdk/core` and `sdk/react`**: their tsconfigs set `isolatedDeclarations`, so every export needs a written type (typecheck and the build both fail without one), and oxc copies it as written. Two traps tsc hid. An exported object with getters needs a written type, or oxc publishes the getters as writable with no error (`sdkConfigStore`). And an object type annotation hides member docs from TypeDoc, which builds the reference pages from source, so `FrakContextManager` uses `x as typeof x` per member instead. `sdk/components` still uses tsc.

## Non-Obvious Patterns

- **Build order is a hard requirement** — downstream packages typecheck against upstream build outputs.
- **CDN `deps.alwaysBundle: [/.*/]`** means every dep (viem, TanStack Query, etc.) ships inside the bundle. Size discipline matters, and so does the ES floor: it is one parse unit, so one above-floor construct anywhere breaks the whole file on an old browser.
- **The listener overlay wins its stacking fight in the top layer, never with `z-index`.** `changeIframeVisibility` promotes `#frak-wallet` with `popover="manual"` while shown. Raising `zIndex` (still 2000001) is not an alternative someone forgot: merchant widgets — Smile.io's launcher, most cookie banners — sit at 2147483647, the int32 ceiling, and are injected on `window.load`, so a tie at the ceiling still loses on DOM order. Re-appending the iframe last would win that tie and reload it, dropping the listener session. The attribute toggling and the inline style resets in that function each guard their own trap; the comments there name them. **`showPopover` is Safari 17+ while the SDK floor is Safari 15.4**, so 15.4-16.6 keeps z-index-only behaviour and the overlap comes back there. That gap is accepted, not outstanding: ~2% of iOS traffic (Statcounter, Aug 2026) against a cosmetic overlap. `<dialog>.showModal()` would cover the floor, but it makes the host page inert and its Esc-fires-`cancel` path closes the overlay without resolving the RPC — a leak on all traffic to fix 2%. Revisit only if analytics disagree or a merchant reports it.
- **Adding a new action is a 4-step sequence** (do not skip):
  1. Add type in `sdk/core/src/types/rpc/*.ts`, extend `IFrameRpcSchema`
  2. Implement in `sdk/core/src/actions/<name>.ts` (pure function, `client: FrakClient`)
  3. Re-export from `sdk/core/src/actions/index.ts`
  4. Add React hook in `sdk/react/src/hook/use<Name>.ts` (wrap with TanStack Query)
- **Action pattern**: `client.request({ method, params })` — never call transports directly.
- **Hook pattern**: `useFrakClient()` + `useQuery`/`useMutation` — never recreate clients.
- **`sdk/legacy` is retired, and its stubs must never settle.** `src/bundle.ts` exposes six no-op exports behind the `NexusSDK` global, each returning a forever-pending promise. That is not laziness: the integrations still loading this bundle chain their setup off the first call, so resolving runs their `console.error` branches, rejecting runs their catch blocks, and resolving successfully runs their success paths — which log every page load. Stalling is the only silent outcome. It publishes only to keep the npm name and the jsdelivr URL alive, and it is Knip-ignored, so nothing will flag an export you add — do not add one.
- **`bun run build:sdk` means "build the JS SDKs"** and must keep meaning that. Native builds are separate scripts — there is no Turborepo here to hang them off, only Bun `--filter` calls.

## Quick Commands

```bash
bun run build:sdk                       # Builds all SDKs in the correct order
bun run test --project core-sdk-unit
bun run test --project react-sdk-unit
```

## Native SDKs (`android/`, `ios/`) — released at 1.0.0

Apache-2.0, not the monorepo's GPL-3.0 (`sdk/{android,ios}/LICENSE`): merchants statically link these
into closed-source store binaries, and the patent grant covers the identity proof-of-possession scheme.

Two artifacts per platform so a merchant taking only tracking never pulls in a web view:

| | Android | iOS |
| --- | --- | --- |
| Core (UI-free) | `id.frak.sdk:core` (`:frak-sdk`) | `FrakSDK` |
| UI (web view) | `id.frak.sdk:ui` (`:frak-sdk-ui`) | `FrakSDKUI` |
| Build | Gradle 9.5.0, AGP 9.1.1, Kotlin 2.4.10 → language/API level 2.2, JVM target 17, `compileSdk 36` | SwiftPM, tools-version 6.0, `.swiftLanguageMode(.v6)` on all four targets |
| Minimum | `minSdk 24`, `explicitApi()` on | iOS 15 |
| Registry | Maven Central Portal (not OSSRH — decommissioned). Namespace `id.frak.sdk` claimed, GPG key live, Portal token wired, `release-android-sdk.yml` on an `android-v*` tag. The Portal takes a zipped Maven tree over REST, so Gradle stages into a local `centralBundle` repo and the workflow uploads; both artifacts go in ONE deployment. `USER_MANAGED` by default | SPM only, no CocoaPods. Mirrored to [`frak-id/frak-ios-sdk`](https://github.com/frak-id/frak-ios-sdk) — SwiftPM reads `Package.swift` from a repo root only, so `sdk/ios` is unreachable to a merchant. `release-ios-sdk.yml` on an `ios-v*` tag |
| Versioning | `frak.sdk.version` in `gradle.properties` is the source of truth for 5 files | `FrakSDKVersion.current` is the source of truth for 3 files |
| Changelog | `sdk/android/CHANGELOG.md` | `sdk/ios/CHANGELOG.md`, also shipped in the mirror payload |

- **MVP surface implemented on both platforms.** Android has been device-tested throughout, iOS since 2026-08-12 — but only against `example/native-{android,ios}`, in debug, on one screen. Nothing has run as a minified release build, against a multi-destination navigation host, or against a published artifact. See `sdk/{android,ios}/README.md`.
- **CI lints/builds/tests both native SDKs**: `.github/workflows/apps.yaml` runs `sdk/android` (ubuntu, JDK 17) and `sdk/ios` (macos-26) on every `dev`/`main` push and PR touching them. A `changes` job (`dorny/paths-filter`) gates each one, so an `apps/**`-only change never boots the 10×-billed macOS runner. **Android now runs `check` too** — `lint`, `build`, `test`, `apiCheck` and `check`, in that order. The narrower four are kept alongside `check` even though it subsumes them, so a failure is attributed by step name. That was previously skipped because Android Lint had never run and `apiCheck` was red without a dump; Android Lint has since run clean and both dumps are committed. Still no emulator or simulator anywhere. `bun run --cwd sdk/ios xcframework` still exits 1; source distribution via SwiftPM is what ships.
- **Releasing is per-platform and by tag, and the two are not paired.** One commit moves every version site for that platform and promotes `[Unreleased]` in its `CHANGELOG.md`; `bun run check:native-versions` (`scripts/native-version.ts`, wired into `sdk/android check` and every `sdk/ios` `run.sh` subcommand) fails if any site drifted or the version has no CHANGELOG section. Pushing the tag re-checks all of it against the tag, publishes, and opens a GitHub release whose body is that section — drafted on Android while the Portal deployment is still `USER_MANAGED`. iOS lints, builds and tests the released tree on macOS *before* the mirror push, because a published version can never be retagged. Nothing compares the Android version to the iOS one: either must be able to take a hotfix alone.
- **Three iOS divergences, each forced by the platform**: the anonymous id lives in `UserDefaults` (Keychain survives uninstall) in its own `id.frak.sdk.identity` suite, alongside the Secure Enclave's wrapped key blob; `DeepLinkHandling` has no `.automatic` case, because a library cannot observe a host's `Scene`/`AppDelegate` URL callbacks the way it can Android's `ActivityLifecycleCallbacks`; the install fallback is a plain App Store URL, so the identity handoff only completes when the wallet is already installed.
- **The two wire formats are pinned to golden fixtures, not to each other.** The identity proof layout and the FrakContext v2 codec are asserted against `sdk/core/src/{identity,context}/fixtures/` on every platform. A port that does not assert against the corpus has not been ported.
- **Unused imports are gated on Android only.** ktlint disabled `no-unused-imports` by default in 1.7 and removes it in 2.0, so both `.editorconfig` files opt back in with `ktlint_standard_no-unused-imports = enabled`. Swift has no equivalent worth having: `swift-format`'s 43 rules do not include one, and SwiftLint's `unused_import` is an analyzer rule that needs a compiler log. Do not cite `swift format` as catching an unused import.
- **There is no Android dex budget check any more, and R8 is now reproducible.** `checkDexSizeBudget` measured unminified d8 output and was retired in `32836c217`, which attributed the SDK through R8's `mapping.txt` at 60 KB of executable code against the 479 KB the gate watched. `example/native-android` now ships `isMinifyEnabled = true` + `isShrinkResources = true` on `release` (debug-signed, so `installRelease` needs no keystore), so `./gradlew :app:assembleRelease` reproduces that. Measured 2026-08-13 driving the full harness on a device: 254 SDK classes reach R8, 23 are shaken out, no `missing_rules.txt`, 1.1 MB APK. The empty `consumer-rules.pro` is what makes that possible — a blanket keep rule would end it.
- **`:frak-sdk` has zero third-party runtime deps** bar `kotlinx-coroutines-core`, which is `api` because `suspend`/`StateFlow` are in the public surface. `:frak-sdk-ui` ships Compose (`implementation`) and `androidx.activity` (`api` — `ComponentActivity` is a `FrakSharing.Builder.build` parameter and `ComponentDialog` hosts the sheet's window); that dependency load is the reason the two artifacts are split. Note the asymmetry: the `@Composable build()` overload is public but `androidx.compose.runtime` is only `implementation`, so a consumer must declare Compose themselves to call it. `08-sharing-sheet-api.md` step C moves Compose out of the base artifact and would settle this. Both iOS targets are genuinely dependency-free.
- **`explicitApi()` on Android is deliberate**: a merchant's binary freezes at store submission, so an accidentally-public helper is one we are stuck supporting forever.
- **`Presenter` lives in the UI artifact, not `sharing/`** — `client.sharing.buildLink()` is 100% local and must stay callable without the web view.
- **`FrakClient` is a sealed concrete class with five namespaces** (`config`, `rewards`, `sharing`, `tracking`, `appLink`), not an interface/protocol. Adding a member is additive on both platforms; nothing can substitute a fake for it, so `frak-sdk-ui`'s tests inject the narrow `SharingDependencies` interface and merchant tests should point `FrakEnvironment.Custom`/`.custom` at a stub server.
- **No exported activity, no intent filter in the SDK manifest**: inbound `fCtx` is wired through `FrakConfig.deepLink`, so the merchant's own router keeps owning their links.
- **`PrivacyInfo.xcprivacy` is a hard gate**: ITMS-91053 lands on the merchant's upload, not ours, and `FrakSDKUI` ships its own because it is separately consumable. Declared: `UserID`, `PurchaseHistory`, `ProductInteraction` on the core; `UserID` + `ProductInteraction` on the UI; `UserDefaults`/`CA92.1` as the only required-reason API, core only. Neither manifest declares `DeviceID` — the anonymous id is deliberately argued as a `UserID` (installation-scoped, gone on uninstall), never a device identifier; do not add the category without re-litigating that argument in the manifest comments.
- **This is where the comment budget keeps breaking**: KDoc/`///` blocks here have twice grown back into design essays — rejected alternatives, "Android does X, we do Y", "this used to…". Both platforms doing the same thing is *not* a reason to narrate the other one in a doc comment; put the cross-platform argument in `docs/plans/native-sdk/` and link it if it matters. `bun run lint:comments` now fails the build on it (5 lines max, shorter than the code, nothing on `@Test`, no history verbs) — run it before you push, and see the root `AGENTS.md` for the rule behind it.

```bash
bun run --cwd sdk/android build   # assembleRelease — no device, this is a library
bun run --cwd sdk/android test    # JVM unit tests
bun run --cwd sdk/android check   # ktlint, ABI gate, tests, Android Lint, version drift
bun run --cwd sdk/android apiDump # write api/*.api; the diff IS the ABI decision
bun run --cwd sdk/ios build       # swift build at an explicit iOS-simulator triple
bun run --cwd sdk/ios test        # two stages: compile at the iOS triple, then run on the host
bun run check:native-versions     # every version site on both SDKs + their CHANGELOG sections
bun run --filter '*/native-*' lint   # ktlint + swift-format across SDKs and harnesses
```

`apiCheck`/`apiDump` exist on Android and hang off `check`. **Both dumps are now committed** —
`frak-sdk/api/frak-sdk.api` and `frak-sdk-ui/api/frak-sdk-ui.api` — `apiCheck` passes, and it runs in CI.
Change a public signature and it goes red until you rerun `bun run --cwd sdk/android apiDump` (JDK 17 +
`ANDROID_HOME`) and review the diff, which *is* the ABI decision. Never run `apiDump` and `apiCheck` in one
Gradle invocation — Gradle rejects the undeclared implicit dependency; `run.sh` keeps them separate.
`explicitApi()` catches a newly-public symbol; only the dump catches a breaking change to an existing one.
The wiring is hand-rolled in `buildSrc` because binary-compatibility-validator registers nothing for an
AGP 9 Android library and its documented replacement is unavailable for the same reason — see
`docs/native-sdk/decisions.md` §2.4, which is also the record of the Builder /
`*Async` / `Interaction` reshaping that gate freezes.

## See Also

Children `sdk/{core,react,components}/AGENTS.md` · `packages/rpc/` (frame-connector source) · `apps/listener/AGENTS.md` (RPC consumer) · `sdk/{android,ios}/README.md` · `docs/plans/native-sdk/`.
