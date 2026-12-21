import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

export type CdnBuild = {
    dir: string;
    /** The version the build's own shim imports its loader from. */
    version: string;
    files: Map<string, Uint8Array>;
};

export type CdnAnswer =
    | {
          kind: "file";
          headers: Record<string, string>;
          body: Uint8Array | string;
          source: string;
      }
    | { kind: "missing"; reason: string };

const SDK_HOST = "sdk.frak.id";
const PACKAGE_HOST = "cdn.jsdelivr.net";
const VERSIONED_LOADER = /components@([^/"'`]+)\/cdn\/loader\.js/;
const PACKAGE_PATH = /^\/npm\/@frak-labs\/components(?:@[^/]+)?(\/.*)?$/;

const TYPES: Record<string, string> = {
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
};
const CROSS_ORIGIN = {
    "access-control-allow-origin": "*",
    "timing-allow-origin": "*",
    "cross-origin-resource-policy": "cross-origin",
};

function walk(dir: string, base = dir, out = new Map<string, Uint8Array>()) {
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path, base, out);
        else out.set(relative(base, path), new Uint8Array(readFileSync(path)));
    }
    return out;
}

export function readCdnBuild(dir: string): CdnBuild {
    if (!existsSync(join(dir, "components.js")))
        throw new Error(
            `${dir} holds no components.js: run \`bun run build:sdk\``
        );
    const files = walk(dir);
    const shim = new TextDecoder().decode(files.get("components.js"));
    const version = VERSIONED_LOADER.exec(shim)?.[1];
    if (!version)
        throw new Error(
            `${dir}/components.js names no components@<version> loader`
        );
    return { dir, version, files };
}

const file = (
    body: Uint8Array | string,
    type: string,
    source: string
): CdnAnswer => ({
    kind: "file",
    headers: { "content-type": type, ...CROSS_ORIGIN },
    body,
    source,
});

/**
 * What the build answers for `url`, or undefined when the URL is not the published SDK's.
 * Mirrors infra/sdk-pointer.ts (`/loader.js` re-exports the versioned jsDelivr loader) and
 * jsDelivr's package URLs, bare one included (saintlazare.fr loads it). `sdkHost` is the stage's.
 */
export function serveCdn(
    build: CdnBuild,
    url: URL,
    sdkHost = SDK_HOST
): CdnAnswer | undefined {
    const { hostname, pathname } = url;
    if (hostname === sdkHost) {
        if (pathname === "/components.js")
            return file(
                build.files.get("components.js") as Uint8Array,
                TYPES[".js"],
                `${build.dir}/components.js`
            );
        if (pathname === "/loader.js")
            return file(
                `export * from "https://${PACKAGE_HOST}/npm/@frak-labs/components@${build.version}/cdn/loader.js";\n`,
                TYPES[".js"],
                `re-export of ${build.dir}/loader.js`
            );
        return undefined;
    }
    if (hostname !== PACKAGE_HOST) return undefined;
    const rest = PACKAGE_PATH.exec(pathname)?.[1];
    if (rest === undefined) return undefined;
    const name = rest.startsWith("/cdn/")
        ? rest.slice("/cdn/".length)
        : rest === "" || rest === "/"
          ? "components.js"
          : undefined;
    if (name === undefined)
        return {
            kind: "missing",
            reason: `${hostname}${pathname}: not a cdn/ file`,
        };
    const body = build.files.get(name);
    if (!body)
        return {
            kind: "missing",
            reason: `${hostname}${pathname}: ${name} is not in ${build.dir}`,
        };
    return file(
        body,
        TYPES[extname(name)] ?? "application/octet-stream",
        `${build.dir}/${name}`
    );
}
