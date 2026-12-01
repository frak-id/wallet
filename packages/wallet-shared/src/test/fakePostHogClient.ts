import type { PostHogClientOptions } from "@frak-labs/core-sdk";
import { afterEach, beforeEach, vi } from "vitest";

export type FakePostHogClient = ReturnType<typeof createFakePostHogClient>;

/** Records every call; identity follows `identify` / `reset` like the real client. */
export function createFakePostHogClient(options: PostHogClientOptions) {
    let identifiedId: string | undefined;
    return {
        options,
        capture: vi.fn(),
        capturePageview: vi.fn(),
        register: vi.fn(),
        identify: vi.fn((id: string) => {
            identifiedId = id;
        }),
        setPersonProperties: vi.fn(),
        reset: vi.fn(() => {
            identifiedId = undefined;
        }),
        flush: vi.fn(),
        close: vi.fn(),
        get distinctId() {
            return identifiedId ?? options.anonymousId();
        },
        get sessionId() {
            return options.session.get?.() ?? "own-session";
        },
        get isIdentified() {
            return identifiedId !== undefined;
        },
    };
}

/** Every fake built by `mockCoreSdk`, oldest first; emptied before each test. */
export const createdClients: FakePostHogClient[] = [];

/**
 * `vi.mock("@frak-labs/core-sdk", mockCoreSdk)` factory, with the module loaded
 * through `vi.hoisted` so `vi.resetModules()` keeps this `createdClients`.
 */
export async function mockCoreSdk(
    importOriginal: () => Promise<typeof import("@frak-labs/core-sdk")>
) {
    return {
        ...(await importOriginal()),
        createPostHogClient: (options: PostHogClientOptions) => {
            const client = createFakePostHogClient(options);
            createdClients.push(client);
            return client;
        },
    };
}

/** Give every test of the file a PostHog stage and an empty `createdClients`. */
export function usePostHogStage() {
    beforeEach(() => {
        createdClients.length = 0;
        vi.stubEnv("POSTHOG_HOST", "https://e.test");
        vi.stubEnv("POSTHOG_TOKEN", "phc_test");
    });
    afterEach(() => {
        vi.stubEnv("POSTHOG_HOST", undefined);
        vi.stubEnv("POSTHOG_TOKEN", undefined);
    });
}
