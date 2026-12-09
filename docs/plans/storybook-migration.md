# Storybook replaces the design-system gallery

Storybook 11 becomes the design system's component workshop. The gallery's checks
(320px overflow, clipped text, focus rings, overlays in a 320px viewport, the
known-findings ratchet) move onto Storybook stories, and `packages/design-system/gallery/`
is deleted. Net effect measured on the spike: about +3,480 lines of stories and config
against about −5,040 lines of gallery sections and shell.

Out of scope: Storybook's agent skills and its AGENTS.md section (a trial on 2026-12-08
found agents used them in 1 of 6 runs and spent 21% more tokens; evidence in the trial's
`summary.txt`), deploying Storybook anywhere, and fixing the a11y findings it reports.

## Commits, one branch, one PR

Branch `feat/design-system-storybook` from `dev`, one PR, merged with a merge commit (not
squashed) so the three steps stay readable in history.

| Commit | Title |
|--------|-------|
| 1 | `build(design-system): add Storybook 11 with stories for every component` |
| 2 | `test(design-system): run the component checks on Storybook stories` |
| 3 | `refactor(design-system): delete the gallery` |

CI only runs the PR head, so commits 1 and 2 are verified locally. Commit 2 runs the old
gallery spec and the new story spec side by side; both outputs and the known-findings
mapping table go in a PR comment.

Files each commit may touch:
- Commit 1: `packages/design-system/{.storybook/**,src/components/**/*.stories.tsx,src/components/**/index.tsx (JSDoc only),case-map/**,package.json,vitest.config.ts,.gitignore}`, `apps/wallet/app/module/common/component/ErrorBoundary/ErrorBoundary.test.tsx`, `bun.lock`, `.github/workflows/apps.yaml`.
- Commit 2: `packages/design-system/{storybook-checks/**,playwright.config.ts,package.json,src/components/**/*.stories.tsx}`, `.github/workflows/apps.yaml`.
- Commit 3: `packages/design-system/{gallery/** (delete),case-map/** (delete),package.json,AGENTS.md,knip config if it names gallery}`, `.github/workflows/apps.yaml`, root `AGENTS.md` if it names the gallery.

## Commit 1: add Storybook 11

Source: branch `spike/storybook-11`, minus `4abe9a6b5` (agent skills, `skills-lock.json`)
and `b67d708fd` (AGENTS.md section).

- [ ] Edits: the commit 1 file list above.
- [ ] Builds:
  - Storybook 11 (`@storybook/react-vite`, addon-docs, addon-a11y, addon-vitest) in `packages/design-system/.storybook/`.
  - Docgen pinned to `typescript@6`, since TS 7 returns no props.
  - `preview-page.css.ts` already lets docs pages scroll (`a9c61301c`).
  - `optimizeDeps.include` for `@vanilla-extract/sprinkles/createRuntimeSprinkles` and `@vanilla-extract/recipes/createRuntimeFn`, so the first page load does not fail with "Failed to fetch dynamically imported module".
  - Telemetry and "what's new" notifications off in `main.ts`.
  - Scripts `storybook`, `storybook:build` and `test:storybook`.
  - The wallet test fix (`72bb91cdf`): `@vitest/browser` narrows `toHaveTextContent` to string|number, which breaks `apps/wallet` typecheck.
- [ ] Builds, parity: every gallery case is rendered by a story. Measured on the spike (2026-12-08): all 53 gallery sections have stories, but the gallery has 430 cases and the spike 341 stories. The gap is mostly worst-case data: 136 gallery worst cases against about 59 worst-like stories (Text keeps 1 of 6, Button 1 of 5), and every one of today's 22 known findings sits on a worst case.
  - Lever: `case-map.ts`, a committed table with one row per gallery case (430 rows) naming the story id that renders that state. Several cases may share one story, as long as the story renders every one of them at once. A state reachable only through controls does not count, because the checks never see it.
  - A script loads both sites and fails if a row is missing, names a story that does not exist, or a gallery case has no row. The table and script are deleted in commit 3.
- [ ] Builds, a11y: axe runs with `a11y: { test: "todo" }`, so its 67 findings (mostly contrast) show in the panel and fail nothing. A Linear issue tracks them.
- [ ] Result you see: `bun run --cwd packages/design-system storybook` serves every component with a docs page, a props table, live controls and Show code.
- [ ] Unit:
  - Root `bun run typecheck` passes. This is the whole repo, not the package; the spike missed the wallet break because it ran only the package.
  - `bun run lint` and `bun run test` pass.
  - The root Vitest workspace lists no story project: `vitest list` shows the same design-system files as `dev`.
  - `test:storybook` passes.
  - The parity script prints no gaps.
- [ ] Live, in its own worktree, with Storybook dev running:
  - Open the Accordion, Button, AlertDialog and AreaChart docs pages.
  - Pass if each page scrolls to its last story, a control change re-renders the canvas, Show code shows the JSX, and the dev server log has no "Failed to fetch dynamically imported module" on a cold cache (delete `node_modules/.cache/storybook` first).
- [ ] Perf: none user-facing; nothing here ships to an app.
  - Record the `node_modules` delta (spike: +61 MB) and the `storybook build` time (spike: 6.0 s) in the PR body.
  - Pass if `bun run build` for every app produces the same bundle-size gate output as `dev` (the `📏 Apps · Production builds & bundle gates` job is green with unchanged numbers).

## Commit 2: run the component checks on stories

- [ ] Edits: the commit 2 file list above.
- [ ] Builds:
  - `gallery/specs/gallery.check.ts` ported to `storybook-checks/stories.check.ts`, with the same checks, engines and env (`*_BROWSERS`, `*_HOST`, opt-in pixels).
  - Playwright's `webServer` builds Storybook statically and serves it (no reused server), and the spec enumerates stories from `storybook-static/index.json`, so a new story is checked with no spec edit.
  - Each story opens at `iframe.html?id=<id>&viewMode=story`.
  - Overflow and clipping are measured inside `#storybook-root`, against the root's own box, not the document. The prototype measured the document and picked up the 16px `layout: "centered"` padding as overflow.
  - Overlay stories open through a `play` function. The spec waits for the story to finish rendering, then asserts the open surface fits 320px.
  - One page load per story runs every check, to keep the run short (prototype: 341 stories in 29 s on 4 Chromium pages, 85 ms each, on a laptop).
- [ ] Builds, findings:
  - `known-findings.ts` is rekeyed to `<kind>:<story id>`.
  - The ratchet stays: a new finding fails, a listed finding that stops occurring fails, and an orphaned key fails.
  - The PR body has a table mapping each of today's 22 gallery findings to its story finding, or saying why it no longer applies.
- [ ] Builds, CI: the `design-system-gallery` job runs the new spec on the same three-engine matrix, renamed "Component checks". The old spec stops running in CI in this PR; it is deleted in commit 3.
- [ ] Result you see: a red CI job when a story overflows at 320px, loses its focus ring, or clips text, naming the story id.
- [ ] Unit:
  - Seed one known defect per check kind into a throwaway story (unbreakable text, a hidden focus ring, an overlay wider than 320px), confirm the spec fails on each, then remove them.
  - Delete one known-findings entry and confirm the ratchet fails.
- [ ] Live: run the old gallery spec and the new story spec locally on Chromium and WebKit. Pass if both are green and the mapping table has no unexplained row.
- [ ] Perf:
  - Metric: wall time of the CI job per engine. Probe: the job durations of the PR's CI run.
  - Baseline, from the last three successful runs of today's job (runs 48026919107, 47828239370, 47327323092, all on PR branch `feat/subscription-rewards`; remeasure on `dev` before commit 2 if one exists by then): Chromium 114–123 s, Firefox 203–214 s, WebKit 142–244 s.
  - Fails above twice the slowest baseline: Chromium 246 s, Firefox 428 s, WebKit 488 s.

## Commit 3: delete the gallery

- [ ] Edits: the commit 3 file list above.
- [ ] Builds:
  - Delete `packages/design-system/gallery/` (sections, shell, styles, registry, old spec, the parity script) and the `gallery` and `test:gallery*` scripts.
  - Rename the env variables to `COMPONENT_CHECKS_*`.
  - Rewrite the two `AGENTS.md` lines in `packages/design-system`: stories live next to each component, the checks cover every story automatically, and the chart-exports rule now applies to chart stories.
  - Remove the `apps.yaml` comment that says the gallery builds from the design system.
- [ ] Result you see: `rg -i gallery packages/design-system .github` finds nothing but the tutorial gallery in `apps/business` (unrelated).
- [ ] Unit: `bun run lint` (including knip), `bun run typecheck` and `bun run test` pass. The component-checks job is green on all three engines.
- [ ] Live: `bun run --cwd packages/design-system storybook` still serves every component. Pass if the sidebar lists the same components as commit 1.
- [ ] Perf: none; this only deletes code.

## Still unproven

- Whether the focus-ring contrast check behaves the same inside Storybook's iframe as on the gallery page; the prototype checked only overflow and render errors.
- Whether WebKit on the macOS runner needs more than 3 workers for 341 stories.
- How many of today's 22 gallery findings reappear as different story findings, which only the commit 2 mapping table settles.
