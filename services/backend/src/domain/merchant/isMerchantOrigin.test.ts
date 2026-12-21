import { describe, expect, it } from "vitest";
import { isMerchantOrigin } from "./isMerchantOrigin";

const ALLOWED = ["shop.example", "legacy.example"];

describe("isMerchantOrigin", () => {
    it.each([
        ["the plain domain", "https://shop.example"],
        ["a www. variant", "https://www.shop.example"],
        ["an uppercase host", "https://SHOP.example"],
        ["an allowed domain entry", "https://legacy.example"],
        ["a dev server port", "http://shop.example:3000"],
    ])("accepts %s", (_name, origin) => {
        expect(isMerchantOrigin(origin, ALLOWED)).toBe(true);
    });

    it("accepts a www. entry in the allowed list for a bare origin", () => {
        expect(
            isMerchantOrigin("https://shop.example", ["www.shop.example"])
        ).toBe(true);
    });

    it.each([
        ["no origin", null],
        ["the literal null origin", "null"],
        ["an unparsable value", "not a url"],
        ["the wallet origin", "https://wallet.frak.id"],
        ["an unrelated site", "https://other.example"],
        ["a lookalike suffix", "https://evilshop.example"],
        ["a subdomain of the merchant", "https://blog.shop.example"],
        ["a native app origin", "capacitor://shop.example"],
    ])("rejects %s", (_name, origin) => {
        expect(isMerchantOrigin(origin, ALLOWED)).toBe(false);
    });
});
