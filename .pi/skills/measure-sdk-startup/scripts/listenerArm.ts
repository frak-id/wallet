/**
 * A listener served from this machine at the stage's wallet origin under /listener, so an arm can run a
 * build that is not deployed. The deployed one (`mirrorListener`) and a build directory
 * (`readListenerBuild`) go through the same crawl and the same serving code: an A/B between them differs
 * only in the files.
 */
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import { die } from "./harness.ts";

export type Reply = {
    status: number;
    headers: Record<string, string>;
    body: string | Uint8Array;
};
/** URL path (`/listener`, `/listener/assets/x.js`) to its Brotli body. */
export type ListenerFiles = Map<string, Uint8Array>;

/** The one compression every served file gets, SDK and listener alike, so arms differ only in the files. */
export function brotli(bytes: Uint8Array): Uint8Array {
    return brotliCompressSync(bytes, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    });
}

const ROOT = "/listener";
const TEXT = new Set([".js", ".css", ".html", ""]);
const TYPES: Record<string, string> = {
    "": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".woff2": "font/woff2",
    ".ico": "image/x-icon",
};
// The chunk graph as Vite writes it: absolute URLs in the HTML, `./x.js` imports and the preload map's `assets/x.js` in chunks.
const ABSOLUTE = /\/listener\/[\w./-]+\.\w+/g;
const RELATIVE = /(?:\.\/|\bassets\/)([\w.-]+\.(?:js|css))/g;
const BACKEND_IN_BUILD =
    /(["'`])(https?:\/\/[^"'`]+)\1,\{fetch:\{credentials:["'`]include/;

type Read = (path: string) => Promise<Uint8Array>;

function references(text: string): string[] {
    return [
        ...[...text.matchAll(ABSOLUTE)].map((m) => m[0]),
        ...[...text.matchAll(RELATIVE)].map((m) => `${ROOT}/assets/${m[1]}`),
    ];
}

async function collect(read: Read, what: string): Promise<ListenerFiles> {
    const raw = new Map<string, Uint8Array>();
    const missing = new Map<string, string>();
    const queue: [path: string, from: string][] = [[ROOT, what]];
    while (queue.length) {
        const [path, from] = queue.pop() as [string, string];
        if (raw.has(path) || missing.has(path)) continue;
        try {
            raw.set(path, await read(path));
        } catch (e) {
            const why = (e as Error).message;
            missing.set(path, path === ROOT ? why : `${why}, named by ${from}`);
            continue;
        }
        if (TEXT.has(extname(path)))
            for (const ref of references(
                new TextDecoder().decode(raw.get(path))
            ))
                queue.push([ref, path]);
    }
    if (missing.size)
        die(
            `${what} is missing files it references:\n${[...missing].map(([p, why]) => `  ${p}: ${why}`).join("\n")}`
        );
    if (![...raw.keys()].some((path) => path.endsWith(".js")))
        die(`${what} references no script, so it is not a listener`);
    return new Map([...raw].map(([path, body]) => [path, brotli(body)]));
}

/** The stage's deployed listener, fetched once with GETs. */
export function mirrorListener(wallet: string): Promise<ListenerFiles> {
    return collect(async (path) => {
        const res = await fetch(`${wallet}${path}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // nginx answers an unknown path with index.html.
        if (
            path !== ROOT &&
            res.headers.get("content-type")?.startsWith("text/html")
        )
            throw new Error("answered with the HTML fallback");
        return new Uint8Array(await res.arrayBuffer());
    }, `the listener at ${wallet}${ROOT}`);
}

/** An `apps/listener` build directory, which must have been built for `backend`. */
export function readListenerBuild(
    dir: string,
    backend: string
): Promise<ListenerFiles> {
    const index = join(dir, "index.html");
    if (!existsSync(index))
        die(
            `${dir} has no index.html: pass the output of \`bun run --cwd apps/listener build\``
        );
    return collect(async (path) => {
        const file = path === ROOT ? index : join(dir, path.slice(ROOT.length));
        if (!existsSync(file)) throw new Error("no such file");
        const bytes = new Uint8Array(readFileSync(file));
        const built =
            extname(file) === ".js" &&
            BACKEND_IN_BUILD.exec(new TextDecoder().decode(bytes))?.[2];
        if (built && built !== backend)
            die(
                `${dir} was built for ${built}, not ${backend}: rebuild with BACKEND_URL=${backend}`
            );
        return bytes;
    }, dir);
}

/** What nginx sends for a listener file, minus the security headers. */
export function serveListener(
    files: ListenerFiles,
    path: string
): Reply | undefined {
    const file = path === `${ROOT}/` ? ROOT : path;
    const body = files.get(file);
    if (!body) return undefined;
    return {
        status: 200,
        headers: {
            "content-type": TYPES[extname(file)] ?? "application/octet-stream",
            "content-encoding": "br",
            "access-control-allow-origin": "*",
            "cache-control":
                file === ROOT
                    ? "public, max-age=300"
                    : "public, max-age=31536000, immutable",
        },
        body,
    };
}
