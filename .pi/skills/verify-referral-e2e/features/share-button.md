# Share button

On a product page the merchant's "Share and earn" button opens the Frak dialog in the listener iframe: the reward in the store currency, a personal share link, and "Collect my rewards", which opens the wallet `/install` page with a reward code.

## Sub-features

- `share-dialog` shows "Up to $32.00" and "Earn up to $32" for the store's reward.
- `share-link` "Copy link" puts `<store>/products/<handle>?fCtx=…&utm_source=frak` on the clipboard.
- `share-collect` "Collect my rewards" opens `/install` in a new tab with a six-letter code and "up to $32".

## How to get to it (user POV)

- Open the product page, scroll to the `frak-button-share` button (labelled "Share and earn!" on frak-dev-05), click it.

## Driving it with verify-referral.sh

Preconditions: `H doctor` is all `ok`.

- **Whole recipe.** `H flow share`. Result `pass`; steps `01-button`, `02-dialog`, `03-after-copy`, `04-install`.
- **Dialog.** `frame.getByRole("button", { name: /copy link/i })` inside the iframe whose URL contains `/listener`. `observed.shareDialog` lists the amounts, all with `$`.
- **Link.** `navigator.clipboard.readText()` after the click; recorded in `created.shareLinks`.
- **Install.** `context.waitForEvent("page")` around "Collect my rewards"; the code is the `D N J X G A` text node, recorded in `created.rewardCodes`; `observed.installPage` lists the amounts.

## Gotchas

- Each run of this flow creates a reward code on dev.
- The share link is made from an anonymous client id, not a wallet: the referral is attributed to whoever later claims the code.
- Wait for `window.FrakSetup.client` before clicking; the button renders before the client is ready.
- The dialog screenshot is viewport-sized on purpose: a full-page capture of a fixed overlay lands mid-page.
