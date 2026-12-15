# AGENTS.md — `scripts/`

Standalone Bun scripts outside every workspace. Non-obvious knowledge only.

## Overview

Two kinds live here. **Gates** (`check-*.ts`) run inside `bun run lint` and fail the build on drift
between hand-maintained sites. **The dependency pipeline** (`dependency-inventory.ts`,
`dependency/`, `upsert-dependency-issue.ts`) resolves every pinned version against its upstream
registry weekly, and on every `dev` push that touches a file it reads, then hands the deltas to an
agent that writes the report issue.

## Traps

- **`scripts/` is in no workspace.** `bun run typecheck` is `--filter '*' typecheck`, so nothing here
  is typechecked by the quality gate — `scripts/tsconfig.json` exists for the editor. Biome lints it,
  vitest runs `scripts/*.test.ts` as the `scripts-unit` project (registered explicitly in the root
  `vitest.config.ts`, because glob discovery only covers the workspace directories). To check types
  by hand, `fetch` needs a lib the root config does not carry:
  ```bash
  cat > /tmp/t.json <<EOF
  {"extends":"$PWD/tsconfig.json",
   "compilerOptions":{"lib":["es2023","dom"],"types":["node"],"typeRoots":["$PWD/node_modules/@types"]},
   "include":["$PWD/scripts/**/*.ts"]}
  EOF
  ./node_modules/.bin/tsgo -p /tmp/t.json --noEmit
  ```
  `types` and `typeRoots` are both load-bearing: without them every `node:` import reports as a
  missing name and the run is all false positives.
  `extract-android-fingerprint.ts` and `write-sandbox-env.ts` call `Bun.*` and need `bun-types`,
  which is why they are outside every include here.
- **`bun.d.ts` declares only the Bun surface these scripts use.** `bun-types` is a per-workspace
  devDependency; adding a root one to typecheck a handful of files is the thing it exists to avoid.
- **Test files must sit at `scripts/*.test.ts`.** `scripts/vitest.config.ts` includes
  `*.{test,spec}.ts` non-recursively, so a test written next to its module under `dependency/` is
  silently never run.

## The gates, and what each one is really protecting

| Script | Truth | Why it exists |
|---|---|---|
| `check-bun-version.ts` | `packageManager` in the root `package.json` | Seven Dockerfile `ARG BUN_VERSION` sites plus what `setup-bun` resolves in CI. A partial bump is silent — CI and the images just run different Bun versions |
| `native-version.ts` | `frak.sdk.version` / `FrakSDKVersion.swift` | 5 Android + 3 iOS sites move as one hand-written commit. A published version is immutable on Maven Central and the SwiftPM mirror, so drift caught after tagging ships uncorrectable |
| `check-ios-floor.ts` | `gen/apple/project.yml` | Thirteen sites. A partial bump is not a warning: `.vN` needs the PackageDescription that shipped it, so an older `swift-tools-version` is a hard parse error while an older `.vN` links fine |
| `check-shopify-api-version.ts` | `api_version` in each extension's `shopify.extension.toml` | `@shopify/ui-extensions` ships one release line per API version, pinned in `apps/shopify/package.json` (the installed one; bun ignores the nested `extensions/*` workspaces) and in the extension's own `package.json`. A toml bump alone typechecks and deploys fine against the old line's types |
| `check-es-version.ts` | `BROWSER_TARGET_ECMA` | The only layer that sees what actually ships — `lib` cannot reject an ambient augmentation and `skipLibCheck` hides dependency `.d.ts` |
| `check-bundle-size.ts` | The `BUDGETS` table in the script | Not in `bun run lint`: it reads built output, so only the `app-builds` CI job runs it, after `build:sdk` and the listener build. An unbuilt directory or a renamed chunk fails instead of passing. Each budget is a fresh build plus 3%, rounded up to a whole KB; lower it in the PR that shrinks the artifact. Sizes come from Bun's `gzipSync`, about 1% above Node's zlib, so they read higher than `bun run --cwd apps/listener chunk:closure` for the same chunks |
| `check-comments.ts` | `comment-budget-baseline.json` | A file may only ever get better. Pay some down, then `bun run lint:comments -- --update-baseline` |
| `check-android-r8-keeps.ts` | The Firebase registrars in the merged release manifest | Not in `bun run lint`: it reads a release build's R8 `seeds.txt`, so only the `wallet-android` CI job runs it. Firebase instantiates each registrar by reflection, and R8's strict full mode (AGP 9's default) drops a no-arg constructor unless a keep rule names it (`<init>()` or `{ *; }`): a clean build, then a crash at startup |
| `store-notes.ts check` | `apps/wallet/store/whatsnew/whatsnew-{en-US,fr-FR}` | r0adkll uploads every `whatsnew-*` file as is, so an extra locale, markdown, or a file over Play's 500 characters (counted raw, trailing newline included) fails the Play upload only after the AAB is built |

## The mobile store release

- **`store-notes.ts collect` + `.github/pi/store-notes.prompt.md` write the store "What's new"** in the
  release PR's `prepare-pr` job (prod only), against the latest non-prerelease `app-*` GitHub release,
  the same "live on the stores" rule as `wallet-ota-hotfix.yml`. The files are committed into the
  release PR, so the PR is where a human edits them; the merge ships the files, not the PR body.
  Commits are filtered to `APP_PATHS` and to user-facing conventional types before the agent sees them.
- **`app-store-draft.ts` runs after `altool`**, in its own Linux job: it waits for processing, reuses
  the editable iOS version (renaming it) or creates one, attaches the build and sets `whatsNew` on
  every localization. It refuses while Apple holds another version (in review, pending release):
  clear that version, then re-run the job alone. It never submits for review.

## The dev → main release PR

- **`release-pr.ts collect` + `.github/pi/release-pr.prompt.md` write the production release PR**
  (`.github/workflows/release-pr.yml`, driven by `/skill:release`). Same split as the store notes:
  the collector owns every number, version, divergence, OTA verdict and PR body; the agent only
  explains them. `check` rejects a draft missing one of the five headings, or citing a `#N` or a
  backticked commit hash that is nowhere in the facts, which is what catches a carried-over or
  invented reference.
- **The OTA verdict re-runs `wallet-ota-hotfix.yml`'s guard**: a detached worktree at the head,
  `apps/wallet/scripts/pin-native-version.sh` at the live `app-*` release, then the same diffs.
  Change the guard and `simulateOta` must follow, or the PR promises an OTA the guard refuses.
- **The trial merge is `git merge-tree --write-tree`** (git ≥ 2.38). Its conflict list is what the
  skill uses to decide whether a `main` → `dev` sync can be resolved automatically (version sites
  only) or goes to a human.
- Run it locally to preview a release: `bun scripts/release-pr.ts collect --out /tmp/c.md --facts
  /tmp/f.json` (defaults `origin/main..origin/dev`; `gh` facts degrade to "unknown" without auth).

## The dependency pipeline

```
dependency/types.ts      the contract: InventoryItem, Flag, Floor, projects, semverDelta(), tierFor()
dependency/registry.ts   upstream lookups only — npm, crates.io, Docker Hub, GitHub, Maven repos, Gradle
dependency/traps.ts      repo knowledge: the gated FLOORS and the per-package TRAPS table
dependency/collect-*.ts  one exported async collector each, resolving to InventoryItem[]
                         five surfaces: infra, ci, cargo, native, npm
dependency-inventory.ts  orchestrates, re-derives tiering, emits JSON   (`bun run deps:inventory`)
upsert-dependency-issue.ts  posts the agent's report + the mechanical appendix to one issue,
                         stamps the inventory fingerprint into it, and answers `--check-changed`
.github/pi/              the agent's prompt and its CI-only model catalogue
.github/workflows/dependency-report.yml   Mondays 06:00 UTC, plus every `dev` push touching a
                         collected file — gated so a push that moves nothing costs no tokens
```

- **Everything collected is a *direct* pin, and the report must never say otherwise.** `bun
  outdated` reads the workspace manifests, `cargo metadata` is called with `--no-deps`, and
  `deprecatedButCurrent()` sweeps declared names. A transitive package cannot reach the inventory,
  so every item has a `locations` entry to edit. #319 is the cautionary tale: the agent wrote
  "transitive only — no location recorded" for `@oslojs/crypto`, `@oslojs/otp` and `prom-client`
  while the inventory held `services/backend/package.json:39`, `:41` and `:56` for exactly those
  three. Nothing in the collectors was wrong; the agent inferred a field it should have read, which
  is why the prompt now forbids the word and forbids recommending `bun why`.
- **A `dev` push run is gated on a fingerprint, not on the diff.** `fingerprint()` hashes every
  item's id, versions, delta, tier, flags, projects and locations — deliberately *not*
  `generatedAt`, or two runs an hour apart would never match. `composeBody` stamps it into the issue
  as an HTML comment, and `--check-changed` compares the fresh inventory against what the open issue
  holds. A push whose inventory is identical skips the agent and the upsert entirely; a weekly or
  manual run passes `--force` and always rewrites, so a prompt-only change still lands. An issue
  with no stamp (or no open issue at all) reads as moved, which is the safe direction.
- **npm items carry `projects`, the workspace *directories* that declare them.** That is the npm
  section's organising key: one entry means one workspace owns the bump, several means it is a
  catalog pin and the edit is one root-manifest line. `bun outdated` is the only place the
  fan-out is written down — its `Workspace` column reads `catalog (@a, @b, …)` for a catalog row,
  and `consumersOf()` is what keeps that from being thrown away. The other four surfaces have no
  `projects` and must not be reorganised by it.
- **Never move version discovery into the report agent.** The agent is forbidden from introducing a
  version that is not in `dependency-inventory.json`, and that guarantee dies the moment it starts
  scanning files for versions itself. A collector that cannot resolve something emits
  `latest: null` with a `note` and the `lookup-failed` flag — it never guesses.
- **Scope is five surfaces, and the exclusions are deliberate.** `native` covers every Gradle build
  (`sdk/android`, `example/native-android`, the Tauri Android project and plugins) and the remote
  `.package(url:)` pins in the Tauri plugins' `ios/Package.swift`. Two things are not collected: the
  PHP plugins, and the `path` packages in those `Package.swift` files. `id.frak.sdk:*` in
  `example/native-android` is our own SDK, held by `check:native-versions`, and is skipped.
- **An androidx `latest` can be out of reach.** A release's `minCompileSdk` can exceed the compileSdk
  of the module that declares it, and AGP then fails the build. The native collector reads
  `minCompileSdk` from the latest version's AAR (`aar-metadata.properties`) instead of trusting
  `latest`, and flags the item `floor-coupled`.
- **Tiering is what keeps the report finite.** ~900 npm and cargo entries are collected; only
  `tier: "research"` reaches the agent. Their minors and patches are `tier: "appendix"` and are
  rendered mechanically by `upsert-dependency-issue.ts` after the agent's body.
  `dependency-inventory.ts` re-derives every tier through `tierFor` rather than trusting the
  collectors.
- **Any `flags` entry promotes an item to `research` regardless of version delta.** That is how a
  mutable tag, a deprecation, or a tag-pinned action inside a workflow holding signing keys gets
  written up even when nothing moved.
- **Scope with `trackedFiles()`, never a filesystem glob.** `plugins/magento/vendor/` and
  `plugins/prestashop/.cache/` are gitignored vendored trees that flood any scanner — that is the
  47-vs-27 `package.json` gap.
- **Lean on the package managers, not on a parser.** `collect-npm.ts` shells out to `bun outdated
  --filter '*'`, which already resolves the workspace graph and the catalog; `collect-cargo.ts`
  shells out to `cargo metadata --format-version 1`, which hands back normalised reqs, kinds and
  targets. Both collectors were three to five times longer when they did that work themselves.
- **`bun outdated` has no `--json`.** The only output is a padded ASCII table with no stability
  guarantee, so `parseOutdated` asserts the header is exactly `Package | Current | Update | Latest |
  Workspace` and throws with the raw output when it is not. A Bun release that reshapes the table
  must break the build, never quietly report nothing outdated.
- **A deprecated package is usually not an outdated one**, so it never reaches that table.
  `deprecatedButCurrent()` sweeps the declared names — names only, no ranges, no resolution — and
  emits an item solely when the registry flags one. Workspace packages are skipped because they are
  unpublished and only ever 404.
- **Collectors must not throw.** One crashed collector is logged and skipped; the run still produces
  a report from the rest. `cargo` missing from a runner yields `[]`, not a failure.
- **Two collectors can legitimately reach the same pin.** `sst` and `@pulumi/kubernetes` are npm
  dependencies and infra pins at once, so `dependency-inventory.ts` merges items sharing a name and
  a location — earlier collectors win the surface and trap, later ones contribute locations — and
  throws on any surviving id collision.
- `GITHUB_TOKEN` is optional locally but caps at 60 requests/hour without it, which is not enough for
  the action pins alone.

## The PR review

- **The review is Atelier's; `review-findings.ts` only reads it.** `.github/workflows/agent-review.yml`
  runs Atelier's agent-review action, which reviews each PR in an Atelier sandbox and posts as
  `github-actions[bot]`, keeping its findings (F1, F2…) across pushes. Its logic lives in
  `KONFeature/atelier` (`actions/agent-review/`), not in this repo. It stays off while
  `vars.ATELIER_URL` is empty, and then no PR is reviewed.
- **`bun run review:findings` decodes the action's private state**: the last
  `<!-- agent-review-state:1:… -->` block of the latest review (gzipped JSON, `src/memory.ts` in
  Atelier; an earlier block can be quoted inside a finding). An Atelier bump that changes that format
  breaks the script and the `agent-review` skill built on it, never the review: rerun it on a
  reviewed PR after bumping the pin.
- **What it is told about this repo is root `REVIEW.md`**, read on the PR's *target* branch, so an edit
  to it only applies once merged. The AGENTS.md files hold the rules; REVIEW.md holds only what a
  review needs on top of them. Its inputs stay at the action's defaults until `src/stats.ts` (atelier
  README, *Measure*) shows a kind of finding being dismissed.

## Anti-Patterns

`console.log` outside the JSON payload in `dependency-inventory.ts` (stdout must stay a clean
document — progress goes through `log()`) · hand-computing a tier instead of calling `tierFor` ·
a hand-maintained coordinate table where the Gradle catalog already declares `version.ref` ·
recommending work in `plugins/magento` · unifying `typescript` with `@typescript/native`.

## See Also

Root `AGENTS.md` · `packages/dev-tooling/src/es-version.ts` (the browser floor) ·
`docs/plans/dependency-report-pipeline.md` (why this pipeline is shaped the way it is).
