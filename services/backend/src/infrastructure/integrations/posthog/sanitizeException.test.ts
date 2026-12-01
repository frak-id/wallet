import { DrizzleQueryError } from "drizzle-orm";
import { HttpRequestError } from "viem";
import { describe, expect, it } from "vitest";
import { redactSecrets, sanitizeException } from "./sanitizeException";

const RPC_URL = "https://erpc.frak.id/main/evm/42161?token=erpc-secret-123";

function asError(value: unknown): Error {
    if (!(value instanceof Error)) throw new Error("expected an Error");
    return value;
}

describe("sanitizeException", () => {
    it("captures a drizzle query error as its driver cause, without the params", () => {
        const cause = new Error(
            'duplicate key value violates unique constraint "email_idx"'
        );
        const error = new DrizzleQueryError(
            "insert into identity_nodes values ($1, $2)",
            ["alice@example.com", "0xabc"],
            cause
        );

        const clean = asError(sanitizeException(error));

        expect(clean.message).toBe(cause.message);
        expect(clean.stack).not.toContain("alice@example.com");
    });

    it("cuts a cause-less drizzle query error before its params", () => {
        const error = new DrizzleQueryError(
            "select * from users where email = $1",
            ["alice@example.com"]
        );

        const clean = asError(sanitizeException(error));

        expect(clean.message).toBe(
            "Failed query: select * from users where email = $1"
        );
        expect(clean.stack).not.toContain("alice@example.com");
        expect(clean.cause).toBeUndefined();
    });

    it("reduces a viem error to its name and short message", () => {
        const error = new HttpRequestError({
            url: RPC_URL,
            body: { method: "eth_call", params: ["0xproof"] },
            status: 502,
        });

        const clean = asError(sanitizeException(error));

        expect(clean.name).toBe("HttpRequestError");
        expect(clean.message).toBe("HTTP request failed.");
        expect(clean.stack).not.toContain("erpc-secret-123");
        expect(clean.stack).not.toContain("0xproof");
    });

    it("redacts credential query parameters in the message, stack and causes", () => {
        const cause = new Error(`fetch failed: ${RPC_URL}`);
        const error = new Error(`upstream ${RPC_URL}&apikey=k1`, { cause });
        error.stack = `Error: upstream ${RPC_URL}\n    at call ${RPC_URL}`;

        const clean = asError(sanitizeException(error));

        expect(clean.message).toBe(
            "upstream https://erpc.frak.id/main/evm/42161?token=[redacted]&apikey=[redacted]"
        );
        expect(clean.stack).toBe(
            `Error: ${clean.message}\n    at call https://erpc.frak.id/main/evm/42161?token=[redacted]`
        );
        expect(asError(clean.cause).message).toBe(
            "fetch failed: https://erpc.frak.id/main/evm/42161?token=[redacted]"
        );
    });

    it("keeps the error name and leaves non-secret parameters alone", () => {
        const error = new TypeError("bad https://x.test/?page=2&secret=s");

        const clean = asError(sanitizeException(error));

        expect(clean.name).toBe("TypeError");
        expect(clean.message).toBe(
            "bad https://x.test/?page=2&secret=[redacted]"
        );
    });
});

describe("redactSecrets", () => {
    it.each([
        ["?token=abc", "?token=[redacted]"],
        ["&api_key=abc&x=1", "&api_key=[redacted]&x=1"],
        ['"?KEY=abc"', '"?KEY=[redacted]"'],
        ["?monkey=abc", "?monkey=abc"],
        ["?access_token=abc", "?access_token=[redacted]"],
        ["&x-api-key=abc", "&x-api-key=[redacted]"],
        ["&client_secret=abc", "&client_secret=[redacted]"],
    ])("%s → %s", (input, expected) => {
        expect(redactSecrets(input)).toBe(expected);
    });
});
