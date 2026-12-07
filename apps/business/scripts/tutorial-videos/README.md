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
- `pause(ms)` gives the viewer time to look; `PACE` (in `common.ts`) scales it, in both recorders. Waits a recording needs to be correct (scroll settle, a page that is still drawing) use `wait`, which `PACE` leaves alone. `expect` is Playwright's.

## Limits

- Demo mode never saves anything. A save or a publish shows its success state, but nothing reaches the backend.
- Some parts of the dashboard load from the backend and stay empty in demo mode: active sessions, billing documents, and domain checks in the store wizard.
- Demo mode never starts the welcome tour by itself. `welcome-tour` starts it through the store, the same way the auto-start does for a new merchant. That only works on `vite dev`, which serves `/src/*` modules.

## Shopify setup video

`videos:shopify` records the Frak app's setup on a **real Shopify dev store**: Shopify's install consent screen, the setup guide, then the two "Finish your setup" cards. It is a separate command because it needs a Shopify login and a visible Chrome window, not the demo-mode dashboard.

```bash
bun run videos:shopify --login                  # once: log in to Shopify by hand
bun run videos:shopify --list                   # segments
bun run videos:shopify --store frak-dev-13 --locale en
bun run videos:shopify --store frak-dev-13 --locale en --from step5 --reset
```

- **Login.** Shopify's login loops in a browser Playwright launched. `--login` opens plain Chrome on `~/.cache/frak-tutorial-videos/shopify-chrome` (outside the repo: it holds a session). Log in, close Chrome completely, then record. Only one Chrome can use that profile.
- **A visible window.** Headless Chrome gets Cloudflare's "Verify you are human" on `admin.shopify.com`, so takes open a real window. Leave it alone until the run ends.
- **Language.** `--locale` picks the app's copy (`apps/shopify/app/i18n/locales`) and must match the Shopify admin's language. The preflight reads `<html lang>` and fails when they differ. The recorder never changes the staff account; switch it in Shopify yourself.
- **Shopify's own text** (Install, Save, App embeds…) lives in `shopify/admin.ts`. English was read in the admin. French entries lack `frVerified` until compared with a French admin; a `fr` run prints which ones. A missing entry throws, nothing is guessed.
- **One clean take per store.** The consent screen only shows before install, and step 1 registers the store with the Frak backend, which has no delete endpoint. A store is pristine once. Re-recording step 1 or the install needs a new store.
- **Segments.** `install`, `step1` … `step7`. Each is cut to its own clip in `out/shopify-setup.<lang>.clips/` and `out/shopify-setup.<lang>.mp4` joins the latest clip of each. A failed run keeps the clips that passed and leaves `.fail.png`, `.fail.aria.yml` and `.fail.webm`. Fix the cause and rerun with `--from <segment>`; `--to <segment>` stops early. One run uses one mouse for all its segments, and each clip's `<id>.json` keeps where the cursor ended: a run started with `--from <id>` begins its cursor there, so clips from separate runs join without the cursor jumping. Record neighbouring segments in one run when you can, since a separate run reloads the page.
- **`--app prod|dev`** picks the Shopify app: prod is `Frak`, dev is `FrakDev`. Default `prod`.
- **Redoing a segment.** `--reset` first undoes the store changes of the segments it is about to record (step 5: switches the Frak Listener embed off and saves). Steps 2 to 4 have no recorder reset: in the app, open Settings, turn off order tracking, disconnect order tracking from Shopify and Frak, then rerun without `--reset`. Steps 6 and 7 are undone by hand in the theme editor (remove the block, Save).
- **Step 5 ends the guide.** Once the Listener is on, the app swaps the guide for the dashboard. Steps 6 and 7 are the "Finish your setup" cards, so the video ends on the dashboard with only the ambassador card left.
- **Block copy follows the store, not the admin.** The share button and banner render in the store's default language. A `fr` take needs a store whose default language is French; a French admin on an English store still shows "Share and earn!".

The public `/guide/shopify` page plays seven videos from `src/module/tutorial/assets/`, built from the clips in `out/shopify-setup.<lang>.clips/`: `shopify-setup.<lang>.mp4` joins `install` to `step5`, then `budget` and `campaigns`, then `create-sales-campaign.<lang>.mp4` cut at its first wizard keyframe (3.36 s in both languages), after a head that ends at 85.88 s in English and 91.56 s in French. Cut the head with `-t` a little before that keyframe's decode time (85.79 and 91.47), or the keyframe leaks into it and the join warns about non-monotonic timestamps. The take is spliced on because "Create a campaign" opens the Frak dashboard, which the Shopify recorder cannot log in to. `shopify-share-button.<lang>.mp4` is `step6` and `shopify-banner.<lang>.mp4` is `step7`. Those two clips start and end mid-movement, so each gets a still hold of its first and last frame (1 s and 1.5 s), encoded with the clips' settings. Everything is joined with `ffmpeg -f concat -c copy`. The "Go further" videos are made the same way: `shopify-ambassador.<lang>.mp4` joins `ambassador` and `ambassadorLive`, `shopify-appearance.<lang>.mp4` is `appearance`, `shopify-thank-you.<lang>.mp4` is `thankYou` and `shopify-customer-share.<lang>.mp4` is `customerShare`, each with the same still holds. `thankYou` also loses the blank page and most of the spinner while the checkout editor loads, cut where the cursor is still on both sides (10.00 to 11.72 s in English, 10.60 to 12.52 s in French).

The last five segments stand alone; record them with `--from ambassador --to customerShare`, or one at a time with the same name for `--from` and `--to`:

- **`ambassador`** publishes the ambassador page and accepts Shopify's data access request (asked once per store). `--reset` hides the page and revokes the optional scopes, but the app then shows "Publish again" and a "page is hidden" notice, so only a store's first take looks like a new merchant.
- **`ambassadorLive`** films the live page. A dev store keeps a storefront password: the recorder reads it from Online Store > Preferences and unlocks the storefront off camera. Right after publishing, the storefront can serve "Page not found" for a while, so `ambassador` waits for the live markup before clicking "See my page"; on a slow store that wait is a still stretch to cut from the clip.
- **`appearance`** uploads the demo brand from `shopify/assets/` (SVG, so the app skips its crop step) and saves both tabs. It stops if the store already shows its listing in the Frak app; `--reset` clears the images, the description and the switch.
- **`thankYou`** opens the checkout editor from Appearance, adds the Frak Post Purchase block to the thank-you page and saves. It ends on the editor preview, not a real order. `--reset` removes the block and saves.
- **`customerShare`** films the storefront share button and pop-up as a first-time visitor (it clears the pop-up's cached language). The reward is staged: the recorder's browser answers the estimated-rewards request with one demo campaign at €5 for each side, so no store needs a live campaign. Nothing is changed on the store.

`budget` creates a pending payment on the store each time it runs (Shopify's billing screen is shown, never approved; a dev store has no payment method, so Approve stays disabled). The app refuses new payments past 10 pending ones.
