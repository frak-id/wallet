---
"@frak-labs/components": patch
---

When a component's `target-interaction` or `products` changes after it is on the page, the reward it shows now follows the new campaign. If the new best reward is a percentage, or no reward matches any more, the old amount and its promotion are cleared instead of staying on screen, and a response for the previous attributes that arrives late is ignored.
