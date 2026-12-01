---
"@frak-labs/core-sdk": minor
"@frak-labs/components": patch
"@frak-labs/react-sdk": minor
---

Reward amounts show as soon as a component renders. New `getMerchantRewards()` reads the merchant's rewards from the backend without the wallet iframe (5 min cache, memory and `sessionStorage`), `setupClient` starts it early, `getMerchantInformation()` is built on it, and the share button, banner and ambassador page no longer wait for the client. The page hands what it fetched to the listener through a new `merchant-rewards` lifecycle event.

`getMerchantInformation()` (and so `useGetMerchantInformation()`) can now reject with a plain `Error` when the rewards request fails, not only with a `FrakRpcError`; the hook's error type is now `FrakRpcError | Error`.
