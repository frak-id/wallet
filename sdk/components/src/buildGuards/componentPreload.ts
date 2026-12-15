/**
 * Build-time rewrite of the CDN loader's component imports, so a chunk's
 * static dependencies start downloading with the chunk itself instead of
 * after it arrives. Works on a rendered chunk's code and the chunk graph,
 * before the minifier runs: hashed file names are still placeholders there,
 * and rolldown swaps them for the real ones in every chunk afterwards.
 */

export type ChunkGraph = Readonly<
    Record<
        string,
        {
            readonly imports: readonly string[];
            readonly dynamicImports: readonly string[];
        }
    >
>;

/** How core recognises a page that names its merchant: a UUID `metadata.merchantId`, or this sessionStorage key. */
export type MerchantSignals = { uuid: RegExp; storageKey: string };

// Links only when the page already names its merchant (Shopify's theme block, or the SDK on a
// previous page): otherwise the rewards wait on /resolve, and an earlier button shows an empty amount.
// Files are recorded either way, and a file the page already links (the shim's) gets no second link.
// `ep` is es-module-shims' "already processed" flag: where Shopify's polyfill runs, it refetches unflagged links.
// `src/components.ts` links the same way.
function preloadHelper({ uuid, storageKey }: MerchantSignals): string {
    return (
        "var __frakRequested=new Set;" +
        "function __frakKnowsMerchant(){try{" +
        `return ${uuid}.test(window.FrakSetup?.config?.metadata?.merchantId??\`\`)` +
        `||!!sessionStorage.getItem(${JSON.stringify(storageKey)})}catch{return false}}` +
        "function __frakPreload(files){const known=__frakKnowsMerchant();for(const file of files){" +
        "const href=new URL(file,import.meta.url).href;" +
        "if(__frakRequested.has(href))continue;__frakRequested.add(href);" +
        'if(!known||document.querySelector("link[rel=modulepreload][href=\'"+href+"\']"))continue;' +
        "const link=document.createElement(`link`);link.rel=`modulepreload`;link.ep=true;" +
        "link.href=href;document.head.append(link)}}\n"
    );
}

const IMPORT_SITE =
    /(?<![\w$.])import\(\s*((?:\/\*[\s\S]*?\*\/\s*)*)(["'`])\.\/([^"'`\s]+\.js)\2\s*\)/g;

const FILE_REFERENCE = /["'`]\.\/([^"'`\s]+\.js)["'`]/g;

function staticClosure(graph: ChunkGraph, entry: string): Set<string> {
    const seen = new Set<string>();
    const pending = [entry];
    for (let file = pending.pop(); file; file = pending.pop()) {
        if (seen.has(file)) continue;
        seen.add(file);
        pending.push(...(graph[file]?.imports ?? []));
    }
    return seen;
}

/**
 * Chunks to fetch alongside `target`: its transitive static imports, minus
 * `target` itself and everything the loader already loaded.
 */
export function preloadFilesFor(
    graph: ChunkGraph,
    loader: string,
    target: string
): string[] {
    const loaded = staticClosure(graph, loader);
    return [...staticClosure(graph, target)].filter(
        (file) => file !== target && !loaded.has(file)
    );
}

/** What a build chunk carries: its graph edges and the name its file was derived from. */
export type NamedChunkGraph = Readonly<
    Record<string, ChunkGraph[string] & { readonly name: string }>
>;

/** Component tag → the files the `components.js` shim links for it. */
export type ShimPreloads = Readonly<Record<string, readonly string[]>>;

/** Written next to the loader by its build, read by the shim's build. */
export const SHIM_PRELOADS_FILE = "shim-preloads.json";

/** Component tag → name of the CDN chunk the loader imports for it. One entry per component the shim preloads. */
export const SHIM_PRELOAD_CHUNKS: Readonly<Record<string, string>> = {
    "frak-button-share": "ButtonShare",
};

/**
 * For each tag, the files the shim links so its component chunk starts downloading
 * before the loader does: the chunk, then its static dependencies, never the loader.
 * Throws when a chunk is missing, ambiguous, or not imported by the loader.
 */
export function shimPreloadsFor(
    chunks: NamedChunkGraph,
    loader: string,
    chunkNames: Readonly<Record<string, string>>
): ShimPreloads {
    const loaderImports = chunks[loader]?.dynamicImports ?? [];
    const table: Record<string, readonly string[]> = {};
    for (const [tag, name] of Object.entries(chunkNames)) {
        const files = Object.keys(chunks).filter(
            (file) => chunks[file].name === name
        );
        if (files.length !== 1) {
            throw new Error(
                `${tag}: expected one chunk named "${name}", found ${files.length}.`
            );
        }
        const [target] = files;
        if (!loaderImports.includes(target)) {
            throw new Error(`${tag}: ${loader} does not import ${target}.`);
        }
        table[tag] = [target, ...preloadFilesFor(chunks, loader, target)];
    }
    return table;
}

/**
 * Rewrite every dynamic import of a chunk in `code` (the loader's) to
 * `(__frakPreload([...deps]),import(...))`, and add the helper once.
 * Throws when an import cannot be matched, so a change in rolldown's output
 * cannot drop the preload silently.
 */
export function addComponentPreloads(
    code: string,
    graph: ChunkGraph,
    loader: string,
    merchant: MerchantSignals
): string {
    const expected = new Set(
        (graph[loader]?.dynamicImports ?? []).filter((file) => file in graph)
    );
    if (expected.size === 0) {
        throw new Error(
            `${loader} has no dynamic import of a chunk, so there is nothing to preload.`
        );
    }

    const matched = new Set<string>();
    let rewritten = 0;
    const result = code.replace(
        IMPORT_SITE,
        (site: string, _comments: string, _quote: string, file: string) => {
            if (!(file in graph)) {
                throw new Error(
                    `${loader} dynamically imports "./${file}", which is not an emitted chunk.`
                );
            }
            matched.add(file);
            const deps = preloadFilesFor(graph, loader, file);
            if (deps.length === 0) return site;
            rewritten++;
            const list = deps.map((dep) => `"./${dep}"`).join(",");
            return `(__frakPreload([${list}]),${site})`;
        }
    );

    const missed = [...expected].filter((file) => !matched.has(file));
    if (missed.length > 0) {
        throw new Error(
            `${loader} dynamically imports ${missed.join(", ")}, but no import() site for it matched the preload rewrite. The output format probably changed.`
        );
    }

    return rewritten > 0 ? preloadHelper(merchant) + result : result;
}

/**
 * Relative `./file.js` references in `code` that point at no emitted file,
 * which is what an unreplaced hash placeholder looks like.
 */
export function findUnresolvedReferences(
    code: string,
    emittedFiles: Iterable<string>
): string[] {
    const emitted = new Set(emittedFiles);
    return [...code.matchAll(FILE_REFERENCE)]
        .map((match) => match[1])
        .filter((file) => !emitted.has(file));
}
