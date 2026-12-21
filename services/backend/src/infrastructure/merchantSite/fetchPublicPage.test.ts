import { describe, expect, it, vi } from "vitest";
import { fetchPublicPage } from "./fetchPublicPage";

const PAGE = "<html><body>hello</body></html>";

const publicDns = vi.fn().mockResolvedValue(["93.184.216.34"]);

function setup(pages: Record<string, Response | Error>) {
    const fetchPage = vi.fn(async (url: string) => {
        const page = pages[url];
        if (!page) return new Response("not found", { status: 404 });
        if (page instanceof Error) throw page;
        return page;
    });
    const fetchHost = (
        host: string,
        addresses = publicDns,
        timeoutMs?: number
    ) =>
        fetchPublicPage(`https://${host}/`, {
            fetchPage,
            addresses,
            timeoutMs,
        });
    return { fetchPage, fetchHost };
}

const html = (body: string, init?: ResponseInit) => new Response(body, init);
const redirect = (location: string) =>
    new Response(null, { status: 301, headers: { location } });

describe("fetchPublicPage", () => {
    it("returns the body of the homepage", async () => {
        const { fetchHost, fetchPage } = setup({
            "https://acme.com/": html(PAGE),
        });

        expect(await fetchHost("acme.com")).toBe(PAGE);
        expect(fetchPage).toHaveBeenCalledWith(
            "https://acme.com/",
            expect.objectContaining({
                redirect: "manual",
                headers: expect.objectContaining({
                    "User-Agent": expect.stringContaining("Frak"),
                }),
            })
        );
    });

    it("follows redirects to the final page", async () => {
        const { fetchHost } = setup({
            "https://acme.com/": redirect("https://www.acme.com/"),
            "https://www.acme.com/": redirect("/fr/"),
            "https://www.acme.com/fr/": html(PAGE),
        });

        expect(await fetchHost("acme.com")).toBe(PAGE);
    });

    it.each([404, 403, 500])("returns null on HTTP %i", async (status) => {
        const { fetchHost } = setup({
            "https://acme.com/": html(PAGE, { status }),
        });

        expect(await fetchHost("acme.com")).toBeNull();
    });

    it("returns null on a network error", async () => {
        const { fetchHost } = setup({
            "https://acme.com/": new Error("connection refused"),
        });

        expect(await fetchHost("acme.com")).toBeNull();
    });

    it("returns null when the redirect chain never ends", async () => {
        const { fetchHost } = setup({
            "https://acme.com/": redirect("https://acme.com/"),
        });

        expect(await fetchHost("acme.com")).toBeNull();
    });

    it("returns null when the request times out", async () => {
        const timeout = vi
            .spyOn(AbortSignal, "timeout")
            .mockReturnValue(AbortSignal.abort());
        const fetchPage = vi.fn(
            async (_url: string, init: { signal: AbortSignal }) => {
                init.signal.throwIfAborted();
                return html(PAGE);
            }
        );

        const result = await fetchPublicPage("https://acme.com/", {
            fetchPage,
            addresses: publicDns,
        });

        expect(timeout).toHaveBeenCalledWith(10_000);
        expect(result).toBeNull();
        timeout.mockRestore();
    });

    it("gives up when DNS resolution outlasts the timeout", async () => {
        const { fetchHost, fetchPage } = setup({
            "https://acme.com/": html(PAGE),
        });
        const hangingDns = vi.fn(() => new Promise<string[]>(() => {}));

        expect(await fetchHost("acme.com", hangingDns, 20)).toBeNull();
        expect(fetchPage).not.toHaveBeenCalled();
    });

    it("only reads the first 2 MB of the page", async () => {
        const filler = "x".repeat(2 * 1024 * 1024);
        const { fetchHost } = setup({
            "https://acme.com/": html(`${filler}SNIPPET`),
        });

        const body = await fetchHost("acme.com");

        expect(body).toHaveLength(2 * 1024 * 1024);
        expect(body).not.toContain("SNIPPET");
    });
});

describe("fetchPublicPage SSRF guard", () => {
    it.each([
        "127.0.0.1",
        "10.0.0.5",
        "169.254.169.254",
        "192.168.1.1",
        "2130706433",
        "0x7f.1",
        "[::1]",
        "[fd00::1]",
        "93.184.216.34",
        "localhost",
        "intranet",
        "shop",
        "api.svc",
        "backend.default.svc.cluster.local",
        "printer.local",
        "db.internal",
        "app.localhost",
        "acme.com:6379",
        "user@169.254.169.254",
        "",
    ])("never sends a request for %s", async (host) => {
        const { fetchHost, fetchPage } = setup({});

        expect(await fetchHost(host)).toBeNull();
        expect(fetchPage).not.toHaveBeenCalled();
    });

    it("never sends a request when the host resolves to a private address", async () => {
        const { fetchHost, fetchPage } = setup({});

        const result = await fetchHost(
            "acme.com",
            vi.fn().mockResolvedValue(["93.184.216.34", "169.254.169.254"])
        );

        expect(result).toBeNull();
        expect(fetchPage).not.toHaveBeenCalled();
    });

    it("never sends a request when the host does not resolve", async () => {
        const { fetchHost, fetchPage } = setup({});

        expect(
            await fetchHost("acme.com", vi.fn().mockResolvedValue([]))
        ).toBeNull();
        expect(
            await fetchHost(
                "acme.com",
                vi.fn().mockRejectedValue(new Error("x"))
            )
        ).toBeNull();
        expect(fetchPage).not.toHaveBeenCalled();
    });

    it.each([
        "http://169.254.169.254/latest/meta-data/",
        "https://localhost/admin",
        "https://admin.internal/",
        "https://acme.com:8443/",
        "ftp://acme.com/",
    ])("does not follow a redirect to %s", async (location) => {
        const { fetchHost, fetchPage } = setup({
            "https://acme.com/": redirect(location),
        });

        expect(await fetchHost("acme.com")).toBeNull();
        expect(fetchPage).toHaveBeenCalledTimes(1);
    });

    it("does not follow a redirect to a host that resolves privately", async () => {
        const { fetchHost, fetchPage } = setup({
            "https://acme.com/": redirect("https://rebind.example.net/"),
        });
        const addresses = vi.fn(async (host: string) =>
            host === "rebind.example.net" ? ["10.1.2.3"] : ["93.184.216.34"]
        );

        expect(await fetchHost("acme.com", addresses)).toBeNull();
        expect(fetchPage).toHaveBeenCalledTimes(1);
    });
});
