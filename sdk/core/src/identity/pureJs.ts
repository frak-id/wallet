/** The pure-JS fallback, imported lazily: a namespace import of the noble entries would keep P-384, P-521 and SHA-512 too. */
export { p256 } from "@noble/curves/nist.js";
export { sha256 } from "@noble/hashes/sha2.js";
