---
"@frak-labs/components": minor
---

`<frak-banner>` explains a referral reward boosted by a Frak promotion, with the referred visitor's own regular amount and the last day ("Offre spéciale Noël Frak double vos gains : jusqu'à 10 € au lieu de 5 €, jusqu'au 31 décembre."). When the banner uses the SDK's own description, the notice takes its place. When a description is passed as `referral-description` or set in the dashboard, it is kept and the notice goes on a line under it; this is always the case on Shopify, whose theme block passes the storefront's translated text. Without a promotion, the banner is unchanged.
