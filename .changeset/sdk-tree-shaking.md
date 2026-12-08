---
"@frak-labs/core-sdk": patch
"@frak-labs/react-sdk": patch
---

Importing the SDK without using it now leaves nothing in the bundle, even when the bundler ignores `sideEffects`. The `TextEncoder` and the React contexts are marked pure, and the default environment is read when needed instead of at module load.
