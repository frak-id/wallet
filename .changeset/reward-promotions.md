---
"@frak-labs/core-sdk": minor
---

Rewards can now carry a Frak promotion. When Frak runs a promotional period on a brand (for example `CHRISTMAS_26`, 2× from December 10 to 24), `MerchantReward.referrer` and `referee` already hold the boosted rewards, and the new optional `MerchantReward.promotion` gives the period's `code`, `multiplier`, `recipients` and dates, with the brand's own reward of each boosted side in `promotion.regular`. `selectBestReward` passes the promotion through on `BestReward.promotion` and adds `regularFormatted`, the same reward formatted without the boost, so a surface can show both; both are set only when the requested audience's side is boosted. A reward without a promotion is unchanged.
