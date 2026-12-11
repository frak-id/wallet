---
"@frak-labs/core-sdk": minor
---

Reward amounts keep their cents: an 8.50 € reward now shows as "8,50 €" instead of "9 €", and `formatAmount` pads "8,5 €" to "8,50 €" and "$12.3" to "$12.30". Whole amounts are unchanged ("23 €"). `formatAmountParts` returns a new `whole` field on `RewardAmountParts`, `true` when the cents round to zero (where `formatAmount` drops them).
