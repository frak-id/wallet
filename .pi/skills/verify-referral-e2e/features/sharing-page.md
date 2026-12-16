# Sharing page

The wallet's standalone `/sharing` page, opened from the thank-you card or an SDK share, shows the reward in the store currency, a "Copy link" button and "Collect my rewards", which leads to `/install`.

## Sub-features

- `sharing-currency` the `currency` query parameter decides the symbol ("Up to $32.00"); without it the page falls back to the merchant's own.
- `sharing-copy` "Copy link" yields a share link with `fCtx`.
- `sharing-collect` "Collect my rewards" opens `/install` with a code and the same currency.

## How to get to it (user POV)

- Click "Share & earn" on the Shopify thank-you page.
- Choose "Share" in the native SDK sheet.

## Driving it with verify-referral.sh

Preconditions: a `/sharing` URL.

- **Whole recipe.** `H flow sharing-page --link '<url>'` or `--from <checkout run>`. Pixel 7 viewport. Steps `01-sharing`, `02-after-copy`, `03-install`.
- **Amounts.** `observed.sharingPage` and `observed.installPage` list every amount; any other currency symbol fails the run.
- **Navigation.** Use `waitUntil: "commit"`: pages with `returnScheme` never fire `load`.

## Gotchas

- Each visit to "Collect my rewards" creates a reward code on dev.
- Codes are valid for 3 days; a link from an old order still works inside that window.
- `/sharing` and `/install` are separate standalone builds, not the wallet SPA.
