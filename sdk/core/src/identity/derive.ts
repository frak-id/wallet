/**
 * Anonymous id derivation: hash the uncompressed public key with SHA-256
 * and hand the digest to `deriveClientIdFromHash` (the pure, frozen part
 * in `canonical.ts`).
 */

import { deriveClientIdFromHash } from "./canonical";
import { hasSubtle, loadPureJs } from "./fallback";

/** WebCrypto's digest; `@noble/hashes` as a lazy chunk where `crypto.subtle` is absent (non-secure pages). */
export async function sha256(data: Uint8Array): Promise<Uint8Array> {
    if (hasSubtle()) {
        const digest = await crypto.subtle
            .digest("SHA-256", data as BufferSource)
            .catch(() => null);
        if (digest) return new Uint8Array(digest);
    }
    return (await loadPureJs()).sha256(data);
}

/**
 * Derive the anonymous client id from an uncompressed P-256 public key
 * (65 bytes, `0x04` prefix).
 */
export async function deriveClientId(
    pubkeyUncompressed: Uint8Array
): Promise<string> {
    return deriveClientIdFromHash(await sha256(pubkeyUncompressed));
}
