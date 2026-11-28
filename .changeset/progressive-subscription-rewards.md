---
"@frak-labs/core-sdk": minor
"@frak-labs/components": minor
---

Estimated rewards of a subscription campaign carry an optional `subscription` block: the rewards of each range of plan steps (`steps`, step 1 being the first payment), and what earns the steps after the first payment (`stepBy`: each paid cycle, each amount paid, or each period subscribed; absent means cycle). `selectBestReward` ranks such a campaign by its whole plan. Its `formatted` stays a bare amount or percentage, and the new `upTo` flag lets a surface word it; the plan itself comes back on `BestReward.subscription`. A plan mixing money with an uncapped share of the payment has no ceiling: its `formatted` is the money floor (fixed and capped steps), flagged `from` instead of `upTo`, and `isPlanReward(best)` tells a plan whether or not it has a figure. `rewardPrefixBefore` reads an "up to" / "from" a template already writes before a placeholder.

The web components read a plan as "up to 30 €" / "jusqu’à 30 €", or "from 10 €" / "à partir de 10 €" for a floor, in the page language. A `{REWARD}` template already saying "up to", "from", "jusqu'à" or "à partir de" before the placeholder is not doubled, and its wording is swapped when it contradicts the figure. `<frak-post-purchase>` now picks and words its reward like `<frak-button-share>`, and the ambassador page, the wallet badge and the post-purchase card have plan wording of their own.
