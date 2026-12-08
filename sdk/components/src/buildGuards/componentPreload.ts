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
// Files are recorded either way, so no link is added for a file an earlier import already fetched.
// `ep` is es-module-shims' "already processed" flag: where Shopify's polyfill runs, it refetches unflagged links.
function preloadHelper({ uuid, storageKey }: MerchantSignals): string {
    return (
        "var __frakRequested=new Set;" +
        "function __frakKnowsMerchant(){try{" +
        `return ${uuid}.test(window.FrakSetup?.config?.metadata?.merchantId??\`\`)` +
        `||!!sessionStorage.getItem(${JSON.stringify(storageKey)})}catch{return false}}` +
        "function __frakPreload(files){const known=__frakKnowsMerchant();for(const file of files){" +
        "const href=new URL(file,import.meta.url).href;" +
        "if(__frakRequested.has(href))continue;__frakRequested.add(href);if(!known)continue;" +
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
