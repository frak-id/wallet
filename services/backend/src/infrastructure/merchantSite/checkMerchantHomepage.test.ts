import { describe, expect, it, vi } from "vitest";
import { checkMerchantHomepage } from "./checkMerchantHomepage";

const SNIPPET =
    '<html><head><script src="https://sdk.frak.id/components.js" defer></script></head></html>';
const PLAIN = "<html><body>hello</body></html>";

function check(domain: string, response: Response | Error) {
    const fetchPage = vi.fn(async () => {
        if (response instanceof Error) throw response;
        return response;
    });
    return {
        fetchPage,
        result: checkMerchantHomepage(domain, {
            fetchPage,
            addresses: vi.fn().mockResolvedValue(["93.184.216.34"]),
        }),
    };
}

describe("checkMerchantHomepage", () => {
    it("reports found when the homepage carries the snippet", async () => {
        const { result, fetchPage } = check("acme.com", new Response(SNIPPET));

        expect(await result).toBe("found");
        expect(fetchPage).toHaveBeenCalledWith(
            "https://acme.com/",
            expect.anything()
        );
    });

    it("reports missing when the homepage answers without the snippet", async () => {
        const { result } = check("acme.com", new Response(PLAIN));

        expect(await result).toBe("missing");
    });

    it("reports unreachable when the homepage cannot be fetched", async () => {
        expect(
            await check("acme.com", new Response(PLAIN, { status: 500 })).result
        ).toBe("unreachable");
        expect(await check("acme.com", new Error("refused")).result).toBe(
            "unreachable"
        );
    });

    it("trims the stored domain before building the url", async () => {
        const { result, fetchPage } = check(" acme.com ", new Response(PLAIN));

        await result;

        expect(fetchPage).toHaveBeenCalledWith(
            "https://acme.com/",
            expect.anything()
        );
    });
});
