import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HttpError, t } from "@backend-utils";
import { Elysia, status } from "elysia";
import { describe, expect, it, vi } from "vitest";
import { INTERNAL_ERROR_BODY, internalErrorMask } from "./internalErrorMask";

const DRIZZLE_MESSAGE =
    'Failed query: select "id" from "merchants" where "merchants"."id" = $1\nparams: not-a-uuid';

const RPC_MESSAGE =
    "HTTP request failed.\n\nURL: https://erpc.example/main/evm/42161?token=secret";

const seenByEarlierHook = vi.fn();

const nestedRoutes = new Elysia({ prefix: "/nested" }).group("/:id", (app) =>
    app.use(
        new Elysia().post("/boom", () => {
            throw new Error(DRIZZLE_MESSAGE);
        })
    )
);

const app = new Elysia()
    .onError({ as: "global" }, ({ error }) => {
        seenByEarlierHook(error);
    })
    .use(internalErrorMask)
    .get("/drizzle", () => {
        throw new Error(DRIZZLE_MESSAGE);
    })
    .get("/pg", () => {
        throw Object.assign(new Error("invalid input syntax for type uuid"), {
            code: "22P02",
        });
    })
    .get("/http-internal", () => {
        throw HttpError.internal("PAYOUT_FAILED", "Payout could not be sent");
    })
    .get("/http-bad-request", () => {
        throw HttpError.badRequest("BAD", "Bad input");
    })
    .get("/thrown-status", () => {
        throw status(503, "Maintenance");
    })
    .get("/rpc-code", () => {
        throw Object.assign(new Error(RPC_MESSAGE), { code: -32603 });
    })
    .get("/status-zero", () => {
        throw Object.assign(new Error("fetch failed: monerium.dev"), {
            status: 0,
        });
    })
    .get("/upstream-429", () => {
        throw Object.assign(new Error(RPC_MESSAGE), { status: 429 });
    })
    .get("/primitive", () => {
        throw "boom";
    })
    .get("/validated/:id", ({ params }) => params.id, {
        params: t.Object({ id: t.String({ format: "uuid" }) }),
    })
    .get("/hex/:value", ({ params }) => params.value, {
        params: t.Object({ value: t.Hex() }),
    })
    .use(nestedRoutes);

function get(path: string) {
    return app.handle(new Request(`http://localhost${path}`));
}

describe("internalErrorMask", () => {
    it("replaces the body of an unexpected error carrying a SQL query", async () => {
        const response = await get("/drizzle");

        expect(response.status).toBe(500);
        expect(await response.text()).toBe(INTERNAL_ERROR_BODY);
    });

    it("masks an error whose own code is a Postgres sqlstate", async () => {
        const response = await get("/pg");

        expect(response.status).toBe(500);
        expect(await response.text()).toBe(INTERNAL_ERROR_BODY);
    });

    it("masks errors thrown from routes nested in grouped plugins", async () => {
        const response = await app.handle(
            new Request("http://localhost/nested/abc/boom", { method: "POST" })
        );

        expect(response.status).toBe(500);
        expect(await response.text()).toBe(INTERNAL_ERROR_BODY);
    });

    it("still hands the real error to hooks mounted before it", async () => {
        seenByEarlierHook.mockClear();

        await get("/drizzle");

        expect(seenByEarlierHook).toHaveBeenCalledWith(
            expect.objectContaining({ message: DRIZZLE_MESSAGE })
        );
    });

    it("keeps the body of a deliberate HttpError 500", async () => {
        const response = await get("/http-internal");

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            success: false,
            code: "PAYOUT_FAILED",
            error: "Payout could not be sent",
        });
    });

    it("keeps the body of an HttpError 4xx", async () => {
        const response = await get("/http-bad-request");

        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({ code: "BAD" });
    });

    it("keeps a thrown status response", async () => {
        const response = await get("/thrown-status");

        expect(response.status).toBe(503);
        expect(await response.text()).toBe("Maintenance");
    });

    it("masks an error carrying a numeric JSON-RPC code", async () => {
        const response = await get("/rpc-code");

        expect(response.status).toBe(500);
        expect(await response.text()).toBe(INTERNAL_ERROR_BODY);
    });

    it("masks an error whose status is 0 as a 500", async () => {
        const response = await get("/status-zero");

        expect(response.status).toBe(500);
        expect(await response.text()).toBe(INTERNAL_ERROR_BODY);
    });

    it("keeps a third-party 4xx status but never its message", async () => {
        const response = await get("/upstream-429");

        expect(response.status).toBe(429);
        const body = await response.text();
        expect(body).toBe("Too Many Requests");
        expect(body).not.toContain("token=secret");
    });

    it("masks a thrown non-object", async () => {
        const response = await get("/primitive");

        expect(response.status).toBe(500);
        expect(await response.text()).toBe(INTERNAL_ERROR_BODY);
    });

    it("keeps validation errors as 422", async () => {
        const response = await get("/validated/not-a-uuid");

        expect(response.status).toBe(422);
        expect(await response.text()).toContain("not-a-uuid");
    });

    it("keeps a t.Hex decode failure as 422", async () => {
        const response = await get("/hex/0xzz");

        expect(response.status).toBe(422);
        expect(await response.text()).toContain("0xzz");
    });

    it("keeps unmatched routes as 404", async () => {
        const response = await get("/does-not-exist");

        expect(response.status).toBe(404);
    });
});

// `src/index.ts` listens on import, so its mount order is read from source.
describe("internalErrorMask mount order in src/index.ts", () => {
    const source = readFileSync(
        join(import.meta.dirname, "../../index.ts"),
        "utf8"
    );
    const at = (needle: string) => {
        const index = source.indexOf(needle);
        expect(index, needle).toBeGreaterThan(-1);
        return index;
    };

    it("mounts after every hook that records the real error", () => {
        const mask = at(".use(internalErrorMask)");
        for (const hook of [
            ".use(httpMetrics)",
            ".use(postHogErrorCapture)",
            "log.into(",
        ]) {
            expect(at(hook), hook).toBeLessThan(mask);
        }
    });

    it("mounts before any route", () => {
        const mask = at(".use(internalErrorMask)");
        for (const route of ['.get("/health"', ".use(commonApi)"]) {
            expect(mask, route).toBeLessThan(at(route));
        }
    });
});
