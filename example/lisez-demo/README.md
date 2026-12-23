# Frak × Lisez! book referral demo

An installable, fully offline prototype of Frak book referral on lisez.com (Editis' consumer book
site), for pitching the integration on a phone, a tablet or a projector. Nothing talks to a backend:
the lisez.com site, Safari, Instagram, the Frak sharing page and the Frak wallet are all mocked, in
French (default) and English.

## The story

| Scenario | Persona | Path |
| --- | --- | --- |
| 1 | **Camille**, the referrer | `lisez.com` home → book page of *La Route du Diable* with the Frak share button (**2 €** per purchase) → Frak sharing page → iOS share sheet → Instagram story → back on the book page, the share block confirms the link is out → Frak install page → onboarding → passkey → wallet, two hours later: Inès bought through the story, **2 € to collect** → Explorer tab with the lisez.com "Livres" super card → books sub-explorer, 8 best-sellers shown, each with its reward (the publisher chooses which books, or the whole catalogue, to open to referral) → book sheet with "Partager ce livre" |
| 2 | **Inès**, the referee | Instagram feed → Camille's story → link sticker → book page in Instagram's in-app browser with the Frak referral banner (**1 €** off) → express Apple Pay → thank-you page with the Frak post-purchase card → `wallet.frak.id` express claim (Face ID, no app) → web wallet, **1 € collected** |
| Finale | both | Both wallets side by side: Camille's with her 2 €, Inès's with her 1 € |

The referee reward stays under the 5 % legal ceiling on book discounts (loi Lang). Rewards are set per book by
the publisher (`src/data/books.ts`) and validated after the 14-day return window.

## Run it

```bash
bun run --cwd example/lisez-demo dev       # http://localhost:3015 (also on the LAN, --host)
bun run --cwd example/lisez-demo build     # dist/, relative paths, works from any folder
bun run --cwd example/lisez-demo preview   # serve the build; the service worker only runs here
```

Deployed by `bun run deploy:example` to `lisez-demo.frak-labs.com` (`infra/example.ts`).

## Install it on a phone

Open the deployed URL once while online. When the launcher shows **Prête hors-ligne / Ready offline**,
every asset is cached: install it (iOS: Share → *Add to Home Screen*; Android/desktop Chrome: the
*Install the demo* button) and it runs in airplane mode. A new deploy is picked up on the next
launch with network; the presenter panel offers a reload when it lands.

## Presenting

- On a laptop or tablet the phone is drawn in a frame; on wide screens the presenter panel sits next
  to it with the current step, what to say, and every step to jump to. The finale splits into the
  two personas' phones.
- On a phone the demo runs edge to edge; the panel opens from the small tab on the left edge.
- Keys (and presentation clickers): `→`/`PageDown` next, `←`/`PageUp` previous, `Home` restart,
  `L` language, `F` frame mode (auto / frame / full screen).
- Tapping the obvious primary action on each screen moves the story forward; state persists across
  reloads.

## How it is built

- `src/core/steps.tsx` is the script: every step names its persona, its chrome (Safari, Instagram's
  in-app browser, a native app or the stage) and the screen it renders. `src/core/store.ts` holds the
  current step (persisted), language and frame mode.
- `src/surfaces/{merchant,social,wallet}` implement the screens behind the typed props in
  `src/surfaces/contracts.ts`; `src/art` is the inline-SVG illustration kit (`src/art/contracts.ts`).
  Frak surfaces use `@frak-labs/design-system` and mirror the real wallet, SDK components and sharing
  page; nothing imports `wallet-shared`.
- `src/data` holds the books, the lisez.com brand, the personas and the campaign rules.
- `src/shell` draws the phone, status bar, browser chromes, transitions and presenter controls;
  `src/stage` holds the launcher, persona intros and finale. System sheets (share sheet, Apple Pay)
  render through `src/shell/DeviceOverlay` so they cover the browser toolbars, as on iOS.
- `vite-plugins/offlineServiceWorker.ts` emits `sw.js`, precaching every built file under a cache name
  hashed from their content.
- `bun run --cwd example/lisez-demo snap -- --steps referrer.book,referrer.books,finale [--lang en] [--desk]`
  screenshots steps into `/tmp/lisez-demo-snaps` for visual review.
- `bun run --cwd example/lisez-demo walk [-- --lang en] [--desk]` plays the whole demo with
  on-screen taps only, failing on a stuck or skipped step, a console error or a failed request.

## Brand and artwork

Book covers are stylized typographic illustrations, not the publishers' artwork. The lisez logo and
brand belong to Editis; this demo reproduces them only to picture the integration.
