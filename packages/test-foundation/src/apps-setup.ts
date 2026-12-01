/**
 * Env stubs and a writable `document.cookie` for the frontend apps
 * (wallet, listener, business). Runs after `shared-setup.ts`.
 */

import { vi } from "vitest";

// Mock environment variables used across apps
vi.stubEnv("STAGE", "test");
vi.stubEnv("BACKEND_URL", "https://backend-test.frak.id");
vi.stubEnv("FRAK_WALLET_URL", "https://wallet-test.frak.id");
// Keeps analytics off whatever the shell exports.
vi.stubEnv("POSTHOG_HOST", undefined);
vi.stubEnv("POSTHOG_TOKEN", undefined);

// Mock document.cookie (used by demo mode and other cookie-based features)
Object.defineProperty(document, "cookie", {
    writable: true,
    value: "",
});
