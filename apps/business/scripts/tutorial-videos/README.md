# Tutorial videos

Records scripted walkthroughs of the merchant dashboard as MP4 files, in French and English.

```bash
bun run videos --list                          # scenarios
bun run videos                                 # every scenario, in French
bun run videos create-sales-campaign --locale fr,en
bun run videos welcome-tour --size 1920x1080 --headed
```

Each run starts its own `vite dev` for `apps/business` on a free port and stops it at the end. It logs in through demo mode (`/demo`), so the data comes from `src/mock/*.json`. Any request that leaves the app's origin is blocked. You don't need SST, a backend or an account. With `--url http://127.0.0.1:3001` it uses a `vite dev` that is already running (`bun run dev:sandbox`), which saves the boot time while you work on a scenario.

Output goes to `out/<scenario>.<lang>.mp4` (gitignored). The video starts where the scenario calls `markStart()`, which `openDashboard()` does for you. The loading frames before that point are cut. Without `ffmpeg` on the `PATH` you get the raw, untrimmed `.webm` instead. When a scenario fails, it leaves `<scenario>.<lang>.fail.png`, `.fail.aria.yml` and `.fail.webm` behind, then the run moves on to the next scenario.

The public `/guide` page plays these files from `src/module/tutorial/assets/`. To refresh them, run `bun run videos --locale fr,en`, then copy `out/*.mp4` into that folder.

## Writing a scenario

Add a file in `scenarios/` that exports a `Scenario`, then register it in `scenarios/index.ts`. Use `salesCampaign.ts` as the reference. `run` gets a `Studio` (`studio.ts`):

- `t("i18n.key")` returns the app's own text for the recorded language. Find elements by role and that text (`page.getByRole("button", { name: t("campaigns.create.actions.publish") })`), never by a hard-coded label. The scenario then works in both languages, and if a key gets renamed the run fails instead of silently clicking the wrong thing.
- `click`, `type`, `moveTo` and `point` glide a cursor that the page draws (headless video has no cursor of its own) and scroll the target into view first. `type` shows each character as it is typed.
- `openHelp()` opens the page's "Help" tour and reads every card. `readTour()` reads a tour that is already open. How long each card stays on screen depends on how much text it has.
- `pause(ms)` gives the viewer time to read. `expect` is Playwright's.

## Limits

- Demo mode never saves anything. A save or a publish shows its success state, but nothing reaches the backend.
- Some parts of the dashboard load from the backend and stay empty in demo mode: active sessions, billing documents, and domain checks in the store wizard.
- Demo mode never starts the welcome tour by itself. `welcome-tour` starts it through the store, the same way the auto-start does for a new merchant. That only works on `vite dev`, which serves `/src/*` modules.
