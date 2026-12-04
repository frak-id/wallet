---
"@frak-labs/components": patch
---

On pages that already name their merchant (`metadata.merchantId`, or the id the SDK kept from a previous page), the share button and the other components appear sooner: the loader starts downloading a component's shared chunks at the same moment as the component itself. Other pages load as before, so the button never shows before its reward can.
