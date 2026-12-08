/**
 * Bytes every Frak surface ships: merchant-page CDN files, npm SDK exports, and the eager boot of
 * each app entry. Builds everything first, then measures the output on disk.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { collectEagerClosure } from "../../../packages/dev-tooling/src/vite";
import { build, quote, root, write } from "./lib.ts";

const gz = (code: Buffer | string) => gzipSync(code).length;

build("sdk", "listener", "wallet", "business");

type Closure = Map<string, Buffer>;
const sumGz = (closure: Closure, minus: Closure = new Map()) =>
    [...closure].reduce(
        (sum, [key, code]) => (minus.has(key) ? sum : sum + gz(code)),
        0
    );
const top = (closure: Closure, minus: Closure = new Map()) =>
    [...closure]
        .filter(([key]) => !minus.has(key))
        .map(([key, code]) => ({ key, bytes: gz(code) }))
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map(
            ({ key, bytes }) =>
                `${key.replace(/-[\w-]{8}\.js$/, "")} ${(bytes / 1000).toFixed(1)}kB`
        )
        .join(", ");

function chunk(dir: string, name: string): string {
    const files = readdirSync(dir).filter(
        (f) =>
            f.endsWith(".js") &&
            (f.startsWith(`${name}-`) || f.startsWith(`${name}.`))
    );
    if (files.length !== 1)
        throw new Error(
            `chunk ${name} in ${dir}: ${files.join(", ") || "none"}`
        );
    return files[0];
}

const ENTRIES = [
    {
        item: "listener",
        dir: "apps/listener/dist",
        html: "index.html",
        base: "/listener/",
    },
    { item: "wallet", dir: "apps/wallet/dist", html: "index.html", base: "/" },
    {
        item: "wallet/sharing",
        dir: "apps/wallet/dist",
        html: "sharing.html",
        base: "/",
    },
    {
        item: "wallet/install",
        dir: "apps/wallet/dist",
        html: "install.html",
        base: "/",
    },
    {
        item: "business",
        dir: "apps/business/dist",
        html: "index.html",
        base: "/",
    },
];

const boots = new Map<string, Closure>();
for (const { item, dir, html, base } of ENTRIES) {
    const abs = join(root, dir);
    const source = readFileSync(join(abs, html), "utf8");
    const local = (src: string) =>
        src.startsWith(base) ? src.slice(base.length) : src.replace(/^\//, "");
    const scripts = [
        ...source.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/g),
    ].map((m) => local(m[1]));
    const styles = [
        ...source.matchAll(
            /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+\.css)"/g
        ),
    ].map((m) => local(m[1]));
    const closure = collectEagerClosure(abs, scripts);
    if (closure.size === 0)
        throw new Error(`${item}: no eager chunk found from ${html}`);
    boots.set(item, closure);
    write(
        `boot-js ${item} ${sumGz(closure)}B note ${quote(`${closure.size} chunks, largest: ${top(closure)}`)}`
    );
    const css = styles.reduce(
        (sum, f) => sum + gz(readFileSync(join(abs, f))),
        0
    );
    write(`boot-css ${item} ${css}B`);
    write(`boot-html ${item} ${gz(source)}B`);
    write(`chunks ${item} ${closure.size}`);
}

// Bytes a listener flow adds on top of the boot closure the iframe already holds.
const listenerDist = join(root, "apps/listener/dist");
const listenerBoot = boots.get("listener") ?? new Map();
for (const [item, name] of [
    ["listener/sharing", "lazy-shared"],
    ["listener/modal", "Modal"],
] as const) {
    const key = `assets/${chunk(join(listenerDist, "assets"), name)}`;
    const closure = collectEagerClosure(listenerDist, [key]);
    write(
        `flow-js ${item} ${sumGz(closure, listenerBoot)}B note ${quote(`largest: ${top(closure, listenerBoot)}`)}`
    );
}

write(
    `sw-js wallet/sw.js ${gz(readFileSync(join(root, "apps/wallet/dist/sw.js")))}B`
);

// What a merchant page loads by script tag, then what each component adds on top of loader.js.
const coreCdn = join(root, "sdk/core/cdn");
write(`cdn-js core/bundle.js ${gz(readFileSync(join(coreCdn, "bundle.js")))}B`);
const componentsCdn = join(root, "sdk/components/cdn");
const loader = collectEagerClosure(componentsCdn, ["loader.js"]);
write(
    `cdn-js components/loader.js ${sumGz(loader)}B note ${quote(`largest: ${top(loader)}`)}`
);
for (const name of [
    "Ambassador",
    "Banner",
    "ButtonShare",
    "ButtonWallet",
    "OpenInAppButton",
    "PostPurchase",
    "RewardReminder",
]) {
    const closure = collectEagerClosure(componentsCdn, [
        chunk(componentsCdn, name),
    ]);
    write(
        `cdn-js components/${name} ${sumGz(closure, loader)}B note ${quote(`on top of loader.js, largest: ${top(closure, loader)}`)}`
    );
}

// npm consumers: one bundle per named export, peers external, as an app's bundler would ship it.
const rolldownPath = createRequire(
    join(root, "sdk/components/package.json")
).resolve("rolldown");
type Output =
    | {
          type: "chunk";
          code: string;
          isDynamicEntry: boolean;
          modules: Record<string, { renderedLength: number }>;
      }
    | { type: "asset" };
type Build = {
    generate: (o: {
        format: "esm" | "iife";
        minify: boolean;
        comments: { legal: boolean };
    }) => Promise<{ output: Output[] }>;
    close: () => Promise<void>;
};
const { rolldown } = (await import(rolldownPath)) as {
    rolldown: (o: Record<string, unknown>) => Promise<Build>;
};
const tmp = mkdtempSync(join(tmpdir(), "uphill-footprint-"));
process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));

type Pkg = {
    name: string;
    exports: Record<string, string | { import: string | { default: string } }>;
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
};
const distOf = (spec: Pkg["exports"][string]) => {
    if (typeof spec === "string") return spec;
    return typeof spec.import === "string" ? spec.import : spec.import.default;
};

async function bundle(
    code: string,
    file: string,
    external: string[],
    sideEffects: boolean
) {
    const input = join(tmp, file);
    await Bun.write(input, code);
    const build = await rolldown({
        input,
        platform: "browser",
        logLevel: "silent",
        external: (id: string) =>
            external.some((p) => id === p || id.startsWith(`${p}/`)),
        resolve: { conditionNames: ["browser", "import", "default"] },
        // A function, because `true` still defers to package.json `sideEffects`. Peers stay out.
        treeshake: sideEffects
            ? {
                  moduleSideEffects: (_id: string, isExternal: boolean) =>
                      !isExternal,
              }
            : true,
    });
    const { output } = await build.generate({
        format: "esm",
        minify: true,
        comments: { legal: false },
    });
    await build.close();
    const chunks = output.flatMap((o) =>
        o.type === "chunk" && !o.isDynamicEntry ? [o] : []
    );
    const bytes = chunks.reduce((sum, o) => sum + gz(o.code), 0);
    const owners = new Map<string, number>();
    for (const [id, { renderedLength }] of chunks.flatMap((o) =>
        Object.entries(o.modules)
    )) {
        const pkg = id.match(
            /node_modules\/((?:@[^/]+\/)?[^/]+)\/(?!.*node_modules)/
        )?.[1];
        const owner =
            pkg ?? id.replace(`${root}/`, "").replace(/\/dist\/.*/, "");
        owners.set(owner, (owners.get(owner) ?? 0) + renderedLength);
    }
    const total = [...owners.values()].reduce((a, b) => a + b, 0) || 1;
    const largest = [...owners]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([owner, n]) => `${owner} ${Math.round((n / total) * 100)}%`)
        .join(", ");
    return {
        bytes,
        largest,
        code: chunks
            .map((o) => o.code)
            .join("")
            .trim(),
    };
}

const PACKAGES = [
    {
        dir: "sdk/core",
        entries: [".", "./actions", "./rewards", "./identity"],
        perExport: true,
    },
    { dir: "sdk/react", entries: ["."], perExport: true },
    {
        dir: "sdk/components",
        entries: [
            "./ambassador",
            "./banner",
            "./buttonShare",
            "./buttonWallet",
            "./openInApp",
            "./postPurchase",
            "./rewardReminder",
        ],
        perExport: false,
    },
];

let n = 0;
for (const { dir, entries, perExport } of PACKAGES) {
    const pkg = (await Bun.file(join(root, dir, "package.json")).json()) as Pkg;
    const external = Object.keys(pkg.peerDependencies ?? {});
    write(
        `runtime-deps ${pkg.name} ${Object.keys(pkg.dependencies ?? {}).length}`
    );
    for (const entry of entries) {
        const spec = pkg.exports[entry];
        if (!spec) throw new Error(`${pkg.name} has no export ${entry}`);
        const file = join(root, dir, distOf(spec));
        const specifier = `${pkg.name}${entry.slice(1)}`;
        if (!perExport) {
            const { bytes, largest } = await bundle(
                `import ${JSON.stringify(file)};\n`,
                `e${n++}.js`,
                external,
                false
            );
            write(
                `npm-size ${quote(specifier)} ${bytes}B note ${quote(`largest: ${largest}`)}`
            );
            continue;
        }
        // A consumer that imports the entry and uses nothing must get nothing, even with sideEffects ignored.
        const residue = await bundle(
            `import ${JSON.stringify(file)};\n`,
            `e${n++}.js`,
            external,
            true
        );
        write(
            `tree-shaking ${quote(specifier)} ${residue.code === "" ? "pass" : `fail note ${quote(`survives an unused import: ${residue.code.slice(0, 160)}`)}`}`
        );
        const names = Object.keys(await import(file)).filter(
            (k) => k !== "default"
        );
        const sizes = await Promise.all(
            names.map((name) =>
                bundle(
                    `import { ${name} } from ${JSON.stringify(file)};\nexport const $ = ${name};\n`,
                    `e${n++}.js`,
                    external,
                    false
                )
            )
        );
        names.forEach((name, i) => {
            const { bytes, largest } = sizes[i];
            // Above 3 kB, name what renders the most bytes, the way a bundle analyzer would.
            write(
                `npm-size ${quote(`${specifier}:${name}`)} ${bytes}B${bytes > 3000 ? ` note ${quote(`largest: ${largest}`)}` : ""}`
            );
        });
    }
}

// Shopify storefront code, in Brotli at quality 11: the unit Shopify's 64 KB extension limit uses.
const br = (code: Buffer | string) =>
    brotliCompressSync(code, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length;
const extensions = join(root, "apps/shopify/extensions");

// The Shopify CLI bundles each extension with esbuild from a generated entry; this replays that
// entry and esbuild's options with rolldown. It lands within 1% on the post-purchase bundle, and
// about 300 B under on the pixel, whose async functions esbuild lowers to generators for es6.
async function extensionBundle(dir: string, entry: string) {
    const input = join(tmp, `${dir}.tsx`);
    await Bun.write(input, entry);
    const build = await rolldown({
        input,
        platform: "browser",
        logLevel: "silent",
        transform: {
            target: "es2015",
            jsx: { runtime: "automatic", importSource: "preact" },
            define: { "process.env.NODE_ENV": '"production"' },
        },
    });
    const { output } = await build.generate({
        format: "iife",
        minify: true,
        comments: { legal: false },
    });
    await build.close();
    return output.flatMap((o) => (o.type === "chunk" ? [o.code] : [])).join("");
}

type ExtensionToml = {
    api_version: string;
    extensions: { targeting?: { target: string; module: string }[] }[];
};
const postPurchase = join(extensions, "checkout-post-purchase");
const toml = Bun.TOML.parse(
    readFileSync(join(postPurchase, "shopify.extension.toml"), "utf8")
) as ExtensionToml;
// API 2025-10 and later register each target through `shopify.extend`, as the CLI's entry does.
if (toml.api_version < "2025-10")
    throw new Error("checkout-post-purchase predates Remote DOM");
const targets = toml.extensions[0]?.targeting ?? [];
write(
    `shopify-bytes checkout-post-purchase ${br(
        await extensionBundle(
            "checkout-post-purchase",
            targets
                .map(
                    ({ target, module }, i) =>
                        `import Target_${i} from ${JSON.stringify(join(postPurchase, module))};shopify.extend(${JSON.stringify(target)}, (...args) => Target_${i}(...args));`
                )
                .join("\n")
        )
    )}B`
);
write(
    `shopify-bytes checkout-web-pixel ${br(
        await extensionBundle(
            "checkout-web-pixel",
            `import ${JSON.stringify(join(extensions, "checkout-web-pixel/src/index.ts"))};`
        )
    )}B`
);

// Theme blocks render into the storefront's HTML; schema and comment blocks never reach the page.
const blocks = join(extensions, "theme-components/blocks");
for (const file of readdirSync(blocks).filter((f) => f.endsWith(".liquid"))) {
    const rendered = readFileSync(join(blocks, file), "utf8")
        .replace(/\{%-?\s*schema\s*-?%\}[\s\S]*?\{%-?\s*endschema\s*-?%\}/g, "")
        .replace(
            /\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g,
            ""
        );
    write(
        `shopify-bytes theme/${file.replace(/\.liquid$/, "")} ${br(rendered)}B`
    );
}
