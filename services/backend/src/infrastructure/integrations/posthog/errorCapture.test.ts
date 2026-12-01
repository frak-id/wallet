import { DrizzleQueryError } from "drizzle-orm";
import { Elysia } from "elysia";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../../utils/httpError";

const { captureException, getPostHog } = vi.hoisted(() => {
    const captureException = vi.fn();
    return {
        captureException,
        getPostHog: vi.fn(() => ({ captureException })),
    };
});

vi.mock("./client", () => ({ getPostHog }));

vi.mock("@backend-infrastructure/external/logger", () => ({
    log: { warn: vi.fn() },
}));

const SESSION_ID = "019b1a2c-3d4e-7f80-9a1b-2c3d4e5f6a7b";

async function makeApp() {
    getPostHog.mockImplementation(() => ({ captureException }));
    vi.resetModules();
    const { postHogErrorCapture } = await import("./errorCapture");
    const identity = new Elysia({ name: "test.identity" })
        .resolve(() => ({ identityGroupId: "group-1" }))
        .as("scoped");
    const routes = new Elysia()
        .use(identity)
        .get("/boom/:id", () => {
            throw new Error("boom");
        })
        .get("/conflict", () => {
            throw HttpError.conflict("TAKEN", "taken");
        })
        .get("/query", () => {
            throw new DrizzleQueryError(
                "select * from users where email = $1",
                ["alice@example.com"]
            );
        });
    const webhook = new Elysia()
        .onError(({ set }) => {
            set.status = 200;
            return "ko: bad signature";
        })
        .group("/ext/merchant/:merchantId/webhook", (group) =>
            group.post("/shopify", () => {
                throw new Error("bad signature");
            })
        );
    const anonymous = new Elysia().get("/anon", () => {
        throw HttpError.internal("DOWN", "down");
    });
    return new Elysia()
        .use(postHogErrorCapture)
        .use(routes)
        .use(anonymous)
        .use(webhook);
}

function call(app: Elysia, path: string, headers: Record<string, string> = {}) {
    return app.handle(new Request(`http://localhost${path}`, { headers }));
}

describe("postHogErrorCapture", () => {
    afterEach(() => {
        captureException.mockReset();
    });

    it("captures a 5xx on the caller's identity group with its session", async () => {
        const app = await makeApp();

        const response = await call(app, "/boom/1", {
            "x-posthog-session-id": SESSION_ID,
        });

        expect(response.status).toBe(500);
        expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
            distinctId: "group-1",
            properties: {
                $session_id: SESSION_ID,
                route: "/boom/:id",
                method: "GET",
                status_code: 500,
                source_surface: "backend",
            },
        });
    });

    it("captures personless without an identity and drops a malformed session id", async () => {
        const app = await makeApp();

        await call(app, "/anon", { "x-posthog-session-id": "not-a-uuid" });

        expect(captureException).toHaveBeenCalledWith(
            expect.objectContaining({ name: "HttpError", message: "down" }),
            {
                distinctId: undefined,
                properties: {
                    route: "/anon",
                    method: "GET",
                    status_code: 500,
                    source_surface: "backend",
                },
            }
        );
    });

    it("skips 4xx errors and unmatched routes", async () => {
        const app = await makeApp();

        await call(app, "/conflict");
        await call(app, "/nowhere");

        expect(captureException).not.toHaveBeenCalled();
    });

    it("keeps the error response when the capture throws", async () => {
        const app = await makeApp();
        captureException.mockImplementation(() => {
            throw new Error("queue full");
        });

        const response = await call(app, "/anon");

        expect(response.status).toBe(500);
        expect(await response.json()).toMatchObject({ code: "DOWN" });
    });

    it("captures a drizzle query error without its params", async () => {
        const app = await makeApp();

        await call(app, "/query");

        const [captured] = captureException.mock.calls[0] ?? [];
        expect(captured).toBeInstanceOf(Error);
        expect(captured.message).toBe(
            "Failed query: select * from users where email = $1"
        );
        expect(captured.stack).not.toContain("alice@example.com");
    });

    it("captures at most 10 exceptions per route and error name per minute", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            const app = await makeApp();

            for (let i = 0; i < 12; i++) await call(app, "/boom/1");
            await call(app, "/anon");
            expect(captureException).toHaveBeenCalledTimes(11);

            vi.advanceTimersByTime(60_000);
            await call(app, "/boom/1");
            expect(captureException).toHaveBeenCalledTimes(12);
        } finally {
            vi.useRealTimers();
        }
    });

    it("tags the merchant webhook errors answered as 200 ko", async () => {
        const app = await makeApp();

        const response = await app.handle(
            new Request("http://localhost/ext/merchant/m1/webhook/shopify", {
                method: "POST",
            })
        );

        expect(response.status).toBe(200);
        expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
            distinctId: undefined,
            properties: expect.objectContaining({
                route: "/ext/merchant/:merchantId/webhook/shopify",
                status_code: 500,
                responded_status: 200,
            }),
        });
    });
});
