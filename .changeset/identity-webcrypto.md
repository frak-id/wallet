---
"@frak-labs/core-sdk": patch
"@frak-labs/react-sdk": patch
"@frak-labs/components": patch
---

The anonymous id's key is now created, signed with and hashed by the browser's WebCrypto, so the pure-JS crypto library is no longer in your bundle: each action that carries the id is about 15 kB gz lighter (`getClientId` 19.7 → 4.6 kB, `createIFrameFrakClient` 27.2 → 12.0 kB), and the components `loader.js` drops from 37 to 22 kB. The library still loads on its own, as a separate file, where WebCrypto is missing (pages served over plain HTTP), and once for a key stored before the SDK kept its public half. Ids and proofs are unchanged, and a key stored by an earlier version keeps its id.
