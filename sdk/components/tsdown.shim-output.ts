import { createContext, Script } from "node:vm";

const LOADER_PREFIX = "https://cdn.jsdelivr.net/npm/@frak-labs/components@";

const MERCHANT_ID = "0b9e4f1a-6c1d-4a4e-9a58-3f6f2f4c1c11";

type ShimRun = {
    globals: string[];
    /** Every import, fetch and appended modulepreload link, in the order the shim made them. */
    events: string[];
};

const noStorage = { getItem: () => null, setItem: () => {} };

/**
 * Runs the shim as a classic script on a page whose `FrakSetup.config` names a merchant, with every
 * component present, and returns the page-visible names it declared and what it did, in order.
 * Dynamic imports are swapped for a recorder; nothing leaves the sandbox.
 */
function runShim(code: string): ShimRun {
    const events: string[] = [];
    const sandbox = {
        window: {
            FrakSetup: {
                config: {
                    metadata: { name: "Shim guard", merchantId: MERCHANT_ID },
                },
            },
            location: { hostname: "shop.example" },
        },
        document: {
            documentElement: { lang: "en" },
            querySelector: (selector: string) =>
                selector.startsWith("link[") ? null : {},
            createElement: () => ({}),
            head: {
                append: (link: { href: string }) =>
                    events.push(`link ${link.href}`),
            },
        },
        navigator: { language: "en" },
        URL,
        localStorage: noStorage,
        sessionStorage: noStorage,
        fetch: (url: string) => {
            events.push(`fetch ${url}`);
            return new Promise(() => {});
        },
        __load: (url: string) => {
            events.push(`import ${url}`);
        },
    };
    const context = createContext(sandbox);
    const before = new Set(Object.getOwnPropertyNames(sandbox));
    const script = new Script(code.replaceAll("import(", "__load("));
    script.runInContext(context);
    const globals = Object.getOwnPropertyNames(sandbox).filter(
        (name) => !before.has(name)
    );
    const firstRun = [...events];
    // A top-level let/const/class is not a global property, but declaring it twice in one global scope is an error.
    try {
        script.runInContext(context);
    } catch (error) {
        // The error comes from the context's own realm, so `instanceof SyntaxError` is false.
        if (!String(error).startsWith("SyntaxError")) {
            throw error;
        }
        globals.push(String(error));
    }
    return { globals, events: firstRun };
}

/**
 * Throws unless the built `components.js` is a classic-script-safe IIFE that adds nothing to the
 * page's global scope, imports exactly `loaderUrl` and nothing else, and on a page naming its
 * merchant requests the loader before it starts any fetch or adds any modulepreload link.
 */
export function assertShimOutput(code: string, version: string): void {
    const loaderUrl = `${LOADER_PREFIX}${version}/cdn/loader.js`;
    const { globals, events } = runShim(code);
    if (globals.length > 0) {
        throw new Error(
            `[shim-output] components.js leaks into the page's global scope: ${globals.join(", ")}.`
        );
    }
    const imported = events.filter((event) => event.startsWith("import "));
    if (imported.length !== 1 || imported[0] !== `import ${loaderUrl}`) {
        throw new Error(
            `[shim-output] components.js must import ${loaderUrl} exactly once, imported: ${imported.map((event) => event.slice(7)).join(", ") || "nothing"}.`
        );
    }
    for (const kind of ["fetch", "link"]) {
        const first = events.findIndex((event) => event.startsWith(`${kind} `));
        if (first === -1) {
            throw new Error(
                `[shim-output] components.js did not start any ${kind} on a page that names its merchant.`
            );
        }
        if (first < events.indexOf(imported[0])) {
            throw new Error(
                `[shim-output] components.js starts a ${kind} before it requests the loader: ${events.join(" | ")}.`
            );
        }
    }
}
