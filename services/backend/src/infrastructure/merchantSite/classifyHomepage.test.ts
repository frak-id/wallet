import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyHomepage } from "./classifyHomepage";

function fixture(name: string): string {
    return readFileSync(
        new URL(`./__fixtures__/${name}`, import.meta.url),
        "utf8"
    );
}

describe("classifyHomepage", () => {
    it.each([
        [
            "apps/shopify/extensions/theme-components/blocks/listener.liquid",
            "shopify-listener.liquid.txt",
        ],
        [
            "plugins/wordpress/includes/class-frak-frontend.php (inline config, pointer script, fallback)",
            "wordpress-class-frak-frontend.php.txt",
        ],
        [
            "plugins/wordpress/includes/class-frak-component-renderer.php (<frak-button-share> only)",
            "wordpress-class-frak-component-renderer.php.txt",
        ],
        [
            "plugins/prestashop/classes/FrakFrontend.php head()",
            "prestashop-FrakFrontend-head.txt",
        ],
        [
            "plugins/prestashop/classes/FrakComponentRenderer.php (<frak-banner> only)",
            "prestashop-FrakComponentRenderer-banner.txt",
        ],
        [
            "sdk/components/README.md script tag install",
            "sdk-components-README.md.txt",
        ],
        [
            "sdk/components/README.md quick start (FrakSetup only)",
            "sdk-components-README.md-quick-start.txt",
        ],
    ])("finds the snippet rendered from %s", (_source, file) => {
        expect(classifyHomepage(fixture(file))).toBe("found");
    });

    it("finds the jsDelivr components shim of the sdk/components/README.md fallback on its own", () => {
        const html =
            '<script src="https://cdn.jsdelivr.net/npm/@frak-labs/components@latest/cdn/components.js" defer></script>';
        expect(classifyHomepage(html)).toBe("found");
    });

    it("finds the dev pointer sdk-dev.frak.id served by plugins/prestashop/classes/FrakUrls.php", () => {
        const html =
            '<script src="https://sdk-dev.frak.id/components.js" defer></script>';
        expect(classifyHomepage(html)).toBe("found");
    });

    it("rejects a page that only mentions frak in prose", () => {
        expect(
            classifyHomepage(fixture("negative-prose-mentions-frak.txt"))
        ).toBe("missing");
    });

    it("rejects unrelated analytics and library scripts", () => {
        expect(
            classifyHomepage(fixture("negative-unrelated-analytics.txt"))
        ).toBe("missing");
    });

    it("rejects an empty page", () => {
        expect(classifyHomepage("")).toBe("missing");
    });
});
