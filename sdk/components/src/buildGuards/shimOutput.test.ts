import { describe, expect, it } from "vitest";
import { assertShimOutput } from "../../tsdown.shim-output";

const URL_9 =
    "https://cdn.jsdelivr.net/npm/@frak-labs/components@9.9.9/cdn/loader.js";
const load = "import(t)";
const early = `fetch("https://backend.test/resolve");document.head.append({href:"https://cdn.test/a.js"})`;
const shim = (steps: string) => `(function(){let t=\`${URL_9}\`;${steps}})();`;
const body = `${load};${early}`;

describe("assertShimOutput", () => {
    it("accepts an IIFE that imports the version's loader once, then starts its work", () => {
        expect(() => assertShimOutput(shim(body), "9.9.9")).not.toThrow();
    });

    it("rejects top-level let, const and class", () => {
        for (const declaration of ["let a=1", "const a=1", "class A{}"]) {
            expect(() =>
                assertShimOutput(`${declaration};${shim(body)}`, "9.9.9")
            ).toThrow(/leaks into the page's global scope/);
        }
    });

    it("rejects top-level var and function", () => {
        for (const declaration of ["var a=1", "function a(){}"]) {
            expect(() =>
                assertShimOutput(`${declaration};${shim(body)}`, "9.9.9")
            ).toThrow(/leaks into the page's global scope: a/);
        }
    });

    it("rejects an ESM-style bundle whose names sit at the top level", () => {
        expect(() =>
            assertShimOutput(`let t=\`${URL_9}\`;${body}`, "9.9.9")
        ).toThrow(/leaks/);
    });

    it("rejects a loader URL of another version", () => {
        expect(() => assertShimOutput(shim(body), "1.0.0")).toThrow(
            /must import .*@1\.0\.0\/cdn\/loader\.js exactly once/
        );
    });

    it("rejects a shim that imports nothing", () => {
        expect(() => assertShimOutput("(function(){})();", "9.9.9")).toThrow(
            /imported: nothing/
        );
    });

    it("rejects a fetch started before the loader is requested", () => {
        expect(() =>
            assertShimOutput(shim(`${early};${load}`), "9.9.9")
        ).toThrow(/starts a fetch before it requests the loader/);
    });

    it("rejects a modulepreload link added before the loader is requested", () => {
        expect(() =>
            assertShimOutput(
                shim(
                    `document.head.append({href:"x"});${load};fetch("https://backend.test/resolve")`
                ),
                "9.9.9"
            )
        ).toThrow(/starts a link before it requests the loader/);
    });

    it("rejects a shim that starts no fetch or link for a page that names its merchant", () => {
        expect(() => assertShimOutput(shim(load), "9.9.9")).toThrow(
            /did not start any fetch/
        );
        expect(() =>
            assertShimOutput(
                shim(`${load};fetch("https://backend.test/resolve")`),
                "9.9.9"
            )
        ).toThrow(/did not start any link/);
    });
});
