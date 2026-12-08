---
"@frak-labs/frame-connector": patch
"@frak-labs/core-sdk": patch
"@frak-labs/react-sdk": patch
"@frak-labs/components": patch
---

Production builds with webpack, Next or Vite now work with the npm packages. Their `exports` maps no longer publish the `development` and `production` conditions, which sent those bundlers to TypeScript source they could not resolve (`Can't resolve './config'`, `Failed to resolve entry for package "@frak-labs/frame-connector"`). The code entries now resolve to `dist/`, as they already did with esbuild; core-sdk's test fixtures stay JSON files under `src/`.
