import { HttpError } from "@backend-utils";
import { SaxesParser, type SaxesTagNS } from "saxes";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";

const ALLOWED_SVG_ELEMENTS = new Set([
    "svg",
    "g",
    "defs",
    "desc",
    "title",
    "metadata",
    "symbol",
    "use",
    "switch",
    "view",
    "style",
    "path",
    "rect",
    "circle",
    "ellipse",
    "line",
    "polyline",
    "polygon",
    "text",
    "tspan",
    "textPath",
    "image",
    "linearGradient",
    "radialGradient",
    "stop",
    "pattern",
    "clipPath",
    "mask",
    "marker",
    "hatch",
    "hatchpath",
    "meshgradient",
    "meshrow",
    "meshpatch",
    "flowRoot",
    "flowRegion",
    "flowPara",
    "flowSpan",
    "flowDiv",
    "filter",
    "feBlend",
    "feColorMatrix",
    "feComponentTransfer",
    "feComposite",
    "feConvolveMatrix",
    "feDiffuseLighting",
    "feDisplacementMap",
    "feDistantLight",
    "feDropShadow",
    "feFlood",
    "feFuncA",
    "feFuncB",
    "feFuncG",
    "feFuncR",
    "feGaussianBlur",
    "feImage",
    "feMerge",
    "feMergeNode",
    "feMorphology",
    "feOffset",
    "fePointLight",
    "feSpecularLighting",
    "feSpotLight",
    "feTile",
    "feTurbulence",
    "animate",
    "animateMotion",
    "animateTransform",
    "set",
    "mpath",
]);

const ANIMATION_ELEMENTS = new Set([
    "animate",
    "animateMotion",
    "animateTransform",
    "set",
]);

// Editor metadata namespaces (inkscape, sodipodi, rdf, adobe…) are inert; these are not.
const ACTIVE_FOREIGN_NAMESPACES = new Set([
    "http://www.w3.org/1999/xhtml",
    "http://www.w3.org/1998/math/mathml",
    "http://www.w3.org/1999/xsl/transform",
    "http://www.w3.org/2001/xinclude",
    "http://www.w3.org/2001/xml-events",
]);

// Encodings in which every ASCII byte decodes to itself, so the UTF-8 parse sees the same markup a browser does.
const ASCII_COMPATIBLE_ENCODINGS = new Set([
    "utf-8",
    "utf8",
    "us-ascii",
    "ascii",
    "iso-8859-1",
    "latin1",
    "windows-1252",
]);

// No internal subset (so no ENTITY), and an external DTD only on www.w3.org.
const STANDARD_SVG_DOCTYPE =
    /^svg(?:\s+PUBLIC\s+(["'])-\/\/W3C\/\/DTD SVG (?:1\.0|1\.1|1\.1 Basic|1\.1 Tiny)\/\/EN\1\s+(["'])https?:\/\/www\.w3\.org\/[^"'\s]*\2|\s+SYSTEM\s+(["'])https?:\/\/www\.w3\.org\/[^"'\s]*\3)?$/;

// A logo or icon needs far less; anything bigger is an embedded raster that belongs in a PNG/WebP upload.
const MAX_SVG_BYTES = 2 * 1024 * 1024;

// Design tools nest a few dozen levels; saxes resolves prefixes by walking the open-tag stack.
const MAX_ELEMENT_DEPTH = 256;

// saxes hands a declared URI to every descendant and keys each prefixed attribute by it, so its length multiplies.
const MAX_NAMESPACE_URI_LENGTH = 256;
const MAX_ATTRIBUTES_PER_ELEMENT = 512;

const SAFE_HREF = /^(?:#|data:image\/(?:png|jpe?g|gif|webp)[;,])/;

const SAFE_CSS_URL =
    /^(?:#|data:(?:image\/(?:png|jpe?g|gif|webp)|font\/[a-z0-9.+-]+|application\/(?:x-)?font-[a-z0-9.+-]+)[;,])/;

// image-set() and friends fetch a bare string as a URL, bypassing the url() check.
const FORBIDDEN_CSS =
    /@import|expression\(|(?<![a-z0-9_-])(?:-webkit-)?(?:image-set|image|src|element|cross-fade)\(/;

const SCRIPT_SCHEME = /(?:java|vb)script:/;

function reject(reason: string): never {
    throw HttpError.badRequest("UNSAFE_SVG", `SVG rejected: ${reason}`);
}

/** Over-eager form for the script-scheme denylist: drops every space and control character. */
function normalize(value: string): string {
    return value.replace(/[\s\p{Cc}]+/gu, "").toLowerCase();
}

function trimC0AndSpace(value: string): string {
    let start = 0;
    let end = value.length;
    while (start < end && value.charCodeAt(start) <= 0x20) start++;
    while (end > start && value.charCodeAt(end - 1) <= 0x20) end--;
    return value.slice(start, end);
}

/** The form a URL parser reads, for allowlist checks: inner spaces stay, so `d ata:` is not `data:`. */
function urlForm(value: string): string {
    return trimC0AndSpace(value.replace(/[\t\n\r]+/g, "")).toLowerCase();
}

function decodeCssEscapes(css: string): string {
    return css.replace(
        /\\(?:([0-9a-fA-F]{1,6})[ \t\n\r\f]?|([\s\S]))/g,
        (_, hex: string | undefined, char: string | undefined) => {
            if (hex === undefined) return char ?? "";
            const codePoint = Number.parseInt(hex, 16);
            const valid =
                codePoint > 0 &&
                codePoint <= 0x10ffff &&
                (codePoint < 0xd800 || codePoint > 0xdfff);
            return valid ? String.fromCodePoint(codePoint) : "\uFFFD";
        }
    );
}

// Resumes after each ")" so the scan stays linear; a "(" in a target means a url( may hide behind it.
function assertSafeCssUrls(css: string): void {
    let start = css.indexOf("url(");
    while (start !== -1) {
        const end = css.indexOf(")", start + 4);
        if (end === -1) reject("unterminated CSS url()");
        const quoted = trimC0AndSpace(css.slice(start + 4, end));
        const target = urlForm(quoted.replace(/^["']|["']$/g, ""));
        if (target.includes("(") || !SAFE_CSS_URL.test(target)) {
            reject(
                "CSS url() may only reference an element of the SVG (#id) or an embedded image or font"
            );
        }
        start = css.indexOf("url(", end + 1);
    }
}

function assertNoScriptScheme(value: string): void {
    if (SCRIPT_SCHEME.test(normalize(value))) {
        reject("javascript: and vbscript: URLs are not allowed");
    }
}

/** Checks a `<style>` body or an attribute value a browser may parse as CSS. */
function assertSafeCss(value: string): void {
    const css = decodeCssEscapes(value).toLowerCase();
    assertNoScriptScheme(css);
    if (FORBIDDEN_CSS.test(css)) {
        reject("@import and URL-loading CSS functions are not allowed");
    }
    assertSafeCssUrls(css);
}

function assertSafeAttributes(tag: SaxesTagNS): void {
    for (const attribute of Object.values(tag.attributes)) {
        const local = attribute.local.toLowerCase();
        if (local.startsWith("on")) {
            reject(
                `event handler attributes are not allowed (${attribute.name})`
            );
        }
        if (local === "href" && !SAFE_HREF.test(urlForm(attribute.value))) {
            reject(
                "links may only reference an element of the SVG (#id) or an embedded PNG, JPEG, GIF or WebP image"
            );
        }
        if (attribute.uri === XML_NAMESPACE && local === "base") {
            reject("xml:base is not allowed");
        }
        assertNoScriptScheme(attribute.value);
        // Only un-namespaced attributes are presentation attributes; editor metadata (inkscape:, sodipodi:) is never CSS.
        if (attribute.uri === "") assertSafeCss(attribute.value);
    }
}

function assertSafeAnimation(tag: SaxesTagNS): void {
    const attributeName = tag.attributes.attributeName?.value ?? "";
    const target = normalize(attributeName).split(":").pop() ?? "";
    if (target === "href" || target === "base" || target.startsWith("on")) {
        reject(`<${tag.local}> may not animate ${attributeName}`);
    }
}

/** @returns whether the element is an SVG `<style>`, whose text must then be checked as CSS */
function assertSafeElement(tag: SaxesTagNS, isRoot: boolean): boolean {
    if (isRoot && (tag.uri !== SVG_NAMESPACE || tag.local !== "svg")) {
        reject("the root element must be <svg> in the SVG namespace");
    }
    // Compared loosely so a padded or upper-cased namespace cannot dodge the allowlist.
    const namespace = tag.uri.trim().toLowerCase();
    if (ACTIVE_FOREIGN_NAMESPACES.has(namespace)) {
        reject(`<${tag.name}> from ${tag.uri} is not allowed`);
    }
    const isSvg = namespace === SVG_NAMESPACE;
    if (isSvg && !ALLOWED_SVG_ELEMENTS.has(tag.local)) {
        reject(`the <${tag.local}> element is not allowed`);
    }
    if (isSvg && ANIMATION_ELEMENTS.has(tag.local)) {
        assertSafeAnimation(tag);
    }
    assertSafeAttributes(tag);
    return isSvg && tag.local === "style";
}

function decodeUtf8(content: Uint8Array): string {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(content);
    } catch {
        return reject("the file must be UTF-8 encoded");
    }
}

/**
 * Validates an uploaded SVG against an element allowlist and URL rules, without modifying it.
 * @throws {HttpError} (400 UNSAFE_SVG) on malformed XML or any active content
 */
export function assertSafeSvg(content: Uint8Array): void {
    if (content.byteLength > MAX_SVG_BYTES) {
        reject("SVG files are limited to 2 MB; upload a PNG or WebP instead");
    }
    const parser = new SaxesParser({ xmlns: true, position: false });
    // One entry per open element: whether it is an SVG <style>.
    const openStyles: boolean[] = [];
    let attributeCount = 0;
    let styleText = "";
    let sawRoot = false;

    parser.on("xmldecl", ({ encoding }) => {
        if (
            encoding &&
            !ASCII_COMPATIBLE_ENCODINGS.has(encoding.toLowerCase())
        ) {
            reject(`unsupported encoding ${encoding}`);
        }
    });
    parser.on("doctype", (doctype) => {
        if (!STANDARD_SVG_DOCTYPE.test(doctype.trim())) {
            reject(
                "only the standard SVG DOCTYPE, without entities, is allowed"
            );
        }
    });
    parser.on("processinginstruction", ({ target }) => {
        if (target.toLowerCase() === "xml-stylesheet") {
            reject("xml-stylesheet instructions are not allowed");
        }
    });
    const insideStyle = () => openStyles.at(-1) === true;
    parser.on("opentagstart", () => {
        attributeCount = 0;
        if (openStyles.length >= MAX_ELEMENT_DEPTH) {
            reject(`elements may not be nested over ${MAX_ELEMENT_DEPTH} deep`);
        }
        // The browser joins only the direct text of <style>, so a child element would split CSS tokens.
        if (insideStyle()) reject("<style> may only contain CSS");
    });
    // Fires before saxes registers a declaration or builds its {uri}local attribute keys.
    parser.on("attribute", ({ name, prefix, value }) => {
        attributeCount++;
        if (attributeCount > MAX_ATTRIBUTES_PER_ELEMENT) {
            reject(
                `elements may not carry over ${MAX_ATTRIBUTES_PER_ELEMENT} attributes`
            );
        }
        const declaresNamespace = name === "xmlns" || prefix === "xmlns";
        if (declaresNamespace && value.length > MAX_NAMESPACE_URI_LENGTH) {
            reject(
                `namespace URIs are limited to ${MAX_NAMESPACE_URI_LENGTH} characters`
            );
        }
    });
    parser.on("opentag", (tag) => {
        openStyles.push(assertSafeElement(tag, !sawRoot));
        sawRoot = true;
    });
    const collectStyleText = (text: string) => {
        if (insideStyle()) styleText += text;
    };
    parser.on("text", collectStyleText);
    parser.on("cdata", collectStyleText);
    parser.on("closetag", () => {
        if (!openStyles.pop()) return;
        if (styleText.includes("<")) {
            reject("<style> may only contain CSS");
        }
        assertSafeCss(styleText);
        styleText = "";
    });

    const text = decodeUtf8(content);
    try {
        parser.write(text).close();
    } catch (error) {
        if (error instanceof HttpError) throw error;
        const detail = error instanceof Error ? error.message : String(error);
        reject(`the file is not well-formed XML (${detail})`);
    }
}
