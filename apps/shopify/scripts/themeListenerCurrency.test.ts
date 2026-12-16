import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Currency, getSupportedCurrency } from "@frak-labs/core-sdk";
import { describe, expect, it } from "vitest";

const listener = readFileSync(
    resolve(__dirname, "../extensions/theme-components/blocks/listener.liquid"),
    "utf-8"
);

const sent = (listener.match(/assign frak_currencies = '([^']*)'/)?.[1] ?? "")
    .split(",")
    .filter(Boolean);

describe("listener block currency", () => {
    it("sends only currencies the SDK formats natively", () => {
        expect(sent.length).toBeGreaterThan(0);
        for (const code of sent) {
            expect(getSupportedCurrency(code as Currency)).toBe(code);
        }
    });
});
