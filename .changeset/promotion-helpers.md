---
"@frak-labs/core-sdk": minor
---

`@frak-labs/core-sdk/rewards` exports two promotion helpers, so every surface shows the same day and title. `formatPromotionEnd(endsAt, locale)` names the promotion's last day in Paris time, reading `endsAt` as exclusive, so a midnight end shows the day before. `isChristmasPromotion(code)` tells whether a promotion gets the Christmas title.
