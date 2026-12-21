import { HttpError } from "@backend-utils";
import { describe, expect, it } from "vitest";
import { assertSafeSvg } from "./svgSafety";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK_NS = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const PNG_DATA_URI =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const figmaLogo = `<svg width="128" height="128" viewBox="0 0 128 128" fill="none" ${SVG_NS} ${XLINK_NS}>
<g clip-path="url(#clip0_12_34)">
<rect width="128" height="128" rx="24" fill="url(#paint0_linear_12_34)"/>
<path d="M40 88L64 40L88 88H40Z" fill="white" fill-opacity="0.9"/>
<rect x="8" y="8" width="32" height="32" fill="url(#pattern0)"/>
</g>
<defs>
<pattern id="pattern0" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_12_34" transform="scale(0.01)"/>
</pattern>
<filter id="filter0_d" x="0" y="0" width="128" height="128" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"/>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
<feOffset dy="4"/>
<feGaussianBlur stdDeviation="2"/>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow"/>
</filter>
<linearGradient id="paint0_linear_12_34" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
<stop stop-color="#FF6B00"/>
<stop offset="1" stop-color="#FFB800"/>
</linearGradient>
<clipPath id="clip0_12_34"><rect width="128" height="128" fill="white"/></clipPath>
<image id="image0_12_34" width="100" height="100" xlink:href="${PNG_DATA_URI}"/>
</defs>
</svg>`;

const illustratorLogo = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator 16.0.0, SVG Export Plug-In . SVG Version: 6.00 Build 0)  -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" id="Layer_1" ${SVG_NS} ${XLINK_NS} x="0px" y="0px"
	 width="200px" height="200px" viewBox="0 0 200 200" enable-background="new 0 0 200 200" xml:space="preserve">
<style type="text/css">
<![CDATA[
	.st0{fill:#1A1A1A;}
	.st1{fill:url(#SVGID_1_);}
	@font-face{font-family:'Brand';src:url("data:font/woff2;base64,d09GMgABAAAAA") format('woff2');}
]]>
</style>
<metadata><?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"/></metadata>
<linearGradient id="SVGID_1_" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="200">
	<stop offset="0" style="stop-color:#FFFFFF"/>
	<stop offset="1" style="stop-color:#000000"/>
</linearGradient>
<g>
	<circle class="st1" cx="100" cy="100" r="90"/>
	<path class="st0" d="M60,140h80L100,60L60,140z"/>
	<text transform="matrix(1 0 0 1 70 190)" font-family="'Brand'" font-size="14">Brand &amp; Co</text>
</g>
</svg>`;

const inkscapeLogo = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg width="64mm" height="64mm" viewBox="0 0 64 64" version="1.1" id="svg5"
   inkscape:version="1.3 (0e150ed6c4, 2023-07-21)" sodipodi:docname="logo (1).svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   ${XLINK_NS} ${SVG_NS}
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:cc="http://creativecommons.org/ns#" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <sodipodi:namedview id="namedview7" pagecolor="#ffffff" inkscape:zoom="2.1" inkscape:current-layer="layer1" />
  <defs id="defs2">
    <inkscape:path-effect effect="spiro" id="path-effect1" is_visible="true" />
    <mask maskUnits="userSpaceOnUse" id="mask1"><rect width="64" height="64" style="fill:#ffffff" /></mask>
  </defs>
  <metadata id="metadata1">
    <rdf:RDF><cc:Work rdf:about=""><dc:format>image/svg+xml</dc:format>
      <dc:type rdf:resource="http://purl.org/dc/dcmitype/StillImage" /></cc:Work></rdf:RDF>
  </metadata>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer" id="layer1" mask="url(#mask1)">
    <image width="16" height="16" preserveAspectRatio="none" xlink:href="${PNG_DATA_URI}"
       id="image1" sodipodi:absref="C:\\Users\\me\\Downloads\\image(1).png" />
    <path style="fill:#0055d4;stroke:none;stroke-width:0.26" d="M 10,10 H 54 V 54 H 10 Z" id="rect1" />
    <use href="#rect1" x="2" />
    <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="4s" repeatCount="indefinite" />
  </g>
</svg>`;

function rejection(svg: string): string | null {
    try {
        assertSafeSvg(new TextEncoder().encode(svg));
        return null;
    } catch (error) {
        if (error instanceof HttpError && error.status === 400) {
            return error.message;
        }
        throw error;
    }
}

function wrap(body: string, namespaces = `${SVG_NS} ${XLINK_NS}`): string {
    return `<svg ${namespaces}>${body}</svg>`;
}

describe("assertSafeSvg", () => {
    it.each([
        ["Figma", figmaLogo],
        ["Illustrator (legacy DOCTYPE)", illustratorLogo],
        ["Inkscape", inkscapeLogo],
    ])("accepts a %s export", (_, svg) => {
        expect(rejection(svg)).toBeNull();
    });

    it.each([
        '-//W3C//DTD SVG 1.0//EN" "http://www.w3.org/TR/2001/REC-SVG-20010904/DTD/svg10.dtd',
        '-//W3C//DTD SVG 1.1 Tiny//EN" "https://www.w3.org/Graphics/SVG/1.1/DTD/svg11-tiny.dtd',
    ])("accepts the standard DOCTYPE %s", (ids) => {
        expect(
            rejection(`<!DOCTYPE svg PUBLIC "${ids}">${wrap("")}`)
        ).toBeNull();
    });

    it.each([
        ["script", wrap("<script>alert(document.domain)</script>")],
        ["uppercase SCRIPT", wrap("<SCRIPT>alert(1)</SCRIPT>")],
        [
            "prefixed svg:script",
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>',
        ],
        [
            "script in a padded SVG namespace",
            wrap(
                '<script xmlns="http://www.w3.org/2000/svg ">alert(1)</script>'
            ),
        ],
        [
            "xhtml script",
            wrap(
                '<h:script xmlns:h="http://www.w3.org/1999/xhtml">alert(1)</h:script>'
            ),
        ],
        [
            "xhtml iframe nested in editor metadata",
            wrap(
                '<i:x xmlns:i="http://www.inkscape.org/namespaces/inkscape"><iframe xmlns="http://www.w3.org/1999/xhtml" src="javascript:alert(1)"/></i:x>'
            ),
        ],
        [
            "foreignObject",
            wrap(
                '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(1)"/></body></foreignObject>'
            ),
        ],
        ["embed", wrap('<embed src="https://evil.example/x.swf"/>')],
        ["object", wrap('<object data="https://evil.example/x"/>')],
        ["anchor", wrap('<a href="#x"><rect width="1" height="1"/></a>')],
        ["onload on root", `<svg ${SVG_NS} onload="alert(1)"/>`],
        ["uppercase ONCLICK", wrap('<rect ONCLICK="alert(1)"/>')],
        ["external href", wrap('<use href="https://evil.example/s.svg#a"/>')],
        [
            "external xlink:href image",
            wrap('<image xlink:href="//evil.example/track.png"/>'),
        ],
        ["javascript href", wrap('<use href="javascript:alert(1)"/>')],
        [
            "entity-encoded javascript xlink:href with whitespace",
            wrap('<image xlink:href=" &#x09;&#106;ava&#x0A;script:alert(1)"/>'),
        ],
        [
            "svg data href",
            wrap('<image href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="/>'),
        ],
        [
            "html data href",
            wrap('<use href="data:text/html;base64,PHNjcmlwdD4="/>'),
        ],
        ["vbscript attribute", wrap('<rect fill="vbscript:msgbox(1)"/>')],
        [
            "CSS url(javascript:) in style attribute",
            wrap('<rect style="fill:url(javascript:alert(1))"/>'),
        ],
        [
            "CSS escaped external url in presentation attribute",
            wrap('<rect fill="u\\72l(https://evil.example/x)"/>'),
        ],
        [
            "external url in style element",
            wrap(
                "<style>.a{background:url('https://evil.example/x.png')}</style>"
            ),
        ],
        [
            "@import",
            wrap('<style>@import "https://evil.example/x.css";</style>'),
        ],
        [
            "@import split across text and CDATA",
            wrap(
                '<style>@im<![CDATA[port "https://evil.example/x.css";]]></style>'
            ),
        ],
        [
            "escaped @import",
            wrap('<style>@\\69mport "https://evil.example/x.css";</style>'),
        ],
        [
            "image-set with a bare string",
            wrap(
                '<style>.a{background:-webkit-image-set("https://evil.example/x.png" 1x)}</style>'
            ),
        ],
        [
            "@import split by a nested <style>",
            wrap(
                '<style>@imp<style/>ort "https://evil.example/x.css";</style>'
            ),
        ],
        [
            "url( split by a <style> inside a foreign element",
            wrap(
                '<style>u<x:y xmlns:x="urn:x"><style/></x:y>rl(https://evil.example/x)</style>'
            ),
        ],
        [
            "@import split by a comment",
            wrap(
                '<style>@imp<!-- x -->ort "https://evil.example/x.css";</style>'
            ),
        ],
        ["unterminated CSS url(", wrap('<rect fill="url(#a"/>')],
        [
            "a namespace URI over 256 characters",
            wrap(`<g xmlns:x="urn:${"a".repeat(300)}"/>`),
        ],
        [
            "an element with over 512 attributes",
            wrap(
                `<rect ${Array.from({ length: 513 }, (_, i) => `data-a${i}=""`).join(" ")}/>`
            ),
        ],
        [
            "xml:base pointing outside",
            `<svg ${SVG_NS} xml:base="https://evil.example/"><image href="#x"/></svg>`,
        ],
        [
            "set targeting xml:base",
            wrap(
                '<rect><set attributeName="xml:base" to="https://evil.example/"/></rect>'
            ),
        ],
        [
            "external url( hidden behind a comment holding url(#",
            wrap(
                "<style>/*url(#*/ .a{fill:url(https://evil.example/x)}</style>"
            ),
        ],
        [
            "external url( hidden behind a string holding url(#",
            wrap(
                '<style>.a{content:"url(#"} .b{fill:url(https://evil.example/x)}</style>'
            ),
        ],
        [
            "data: href with an inner space (relative URL to a browser)",
            wrap('<use href="d ata:image/png,/../other/logo.svg#x"/>'),
        ],
        [
            "CSS url with an inner space in a quoted data: target",
            wrap("<rect fill=\"url('d ata:image/png,x')\"/>"),
        ],
        [
            "markup smuggled in a style CDATA",
            wrap(
                "<style><![CDATA[</style><img src=x onerror=alert(1)>]]></style>"
            ),
        ],
        [
            "animate targeting href",
            wrap(
                '<use xlink:href="#x"><animate attributeName="href" values="#y;#z"/></use>'
            ),
        ],
        [
            "set targeting xlink:href",
            wrap('<use><set attributeName="xlink:href" to="#x"/></use>'),
        ],
        [
            "set targeting an event attribute",
            wrap('<rect><set attributeName="onclick" to="x"/></rect>'),
        ],
        [
            "xml-stylesheet instruction",
            `<?xml-stylesheet type="text/xsl" href="data:text/xsl,x"?>${wrap("")}`,
        ],
        [
            "DOCTYPE with an internal subset",
            `<!DOCTYPE svg [<!ENTITY a "b">]>${wrap("<text>&a;</text>")}`,
        ],
        [
            "DOCTYPE pointing to an attacker DTD",
            `<!DOCTYPE svg SYSTEM "https://evil.example/xxe.dtd">${wrap("")}`,
        ],
        [
            "W3C public id with an attacker system id",
            `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "https://evil.example/svg11.dtd">${wrap("")}`,
        ],
        [
            "billion laughs",
            `<!DOCTYPE svg [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;">]>${wrap("<text>&lol2;</text>")}`,
        ],
        ["undefined entity", wrap("<text>&nbsp;</text>")],
        ["non-SVG root", '<html xmlns="http://www.w3.org/1999/xhtml"/>'],
        ["root without the SVG namespace", "<svg><rect/></svg>"],
        ["malformed XML", wrap("<rect>")],
        [
            "UTF-16 declaration",
            `<?xml version="1.0" encoding="UTF-16"?>${wrap("")}`,
        ],
    ])("rejects %s", (_, svg) => {
        expect(rejection(svg)).toMatch(/^SVG rejected: /);
    });

    it.each([
        ["leading/trailing whitespace", '<use href=" \t#a\n "/>'],
        [
            "a tab inside the scheme",
            '<use href="da&#9;ta:image/png;base64,AAAA"/>',
        ],
    ])(
        "accepts an internal href with %s, as a URL parser reads it",
        (_, use) => {
            expect(rejection(wrap(use))).toBeNull();
        }
    );

    it("rejects an SVG over the size cap", () => {
        const padding = `<desc>${"a".repeat(2 * 1024 * 1024)}</desc>`;
        expect(rejection(wrap(padding))).toMatch(/2 MB/);
    });

    it("rejects nesting deeper than the depth cap", () => {
        const depth = 10_000;
        const svg = wrap(`${"<g>".repeat(depth)}${"</g>".repeat(depth)}`);
        expect(rejection(svg)).toMatch(/nested/);
    });

    it.each([
        ["url(# x200k", `<rect fill="${"url(#".repeat(200_000)})"/>`],
        ["url( x200k", `<rect fill="${"url(".repeat(200_000)}"/>`],
        [
            "a large <style>",
            `<style>${".a{fill:url(#g);stroke:url( '#h' )}".repeat(40_000)}</style>`,
        ],
        [
            "a long whitespace run in a href",
            `<use href="#a${" ".repeat(1_000_000)}b"/>`,
        ],
        [
            "a 1 MB default namespace shared by 240k elements",
            `<g xmlns="${"a".repeat(1_000_000)}">${"<b/>".repeat(240_000)}</g>`,
        ],
        [
            "a 1 MB prefix namespace keying 70k attributes",
            `<g xmlns:x="${"a".repeat(1_000_000)}" ${Array.from(
                { length: 70_000 },
                (_, i) => `x:a${i}=""`
            ).join(" ")}/>`,
        ],
        [
            "a 256-char default namespace shared by 450k elements",
            `<g xmlns="${"A".repeat(256)}">${"<b/>".repeat(450_000)}</g>`,
        ],
        [
            "a 256-char namespace keying many capped attribute sets",
            `<g xmlns:x="${"a".repeat(256)}">${`<x:b ${Array.from(
                { length: 512 },
                (_, i) => `x:a${i}=""`
            ).join(" ")}/>`.repeat(250)}</g>`,
        ],
        [
            "deep prefixed nesting",
            `<g xmlns:x="urn:x">${"<x:g>".repeat(200_000)}</g>`,
        ],
    ])("validates %s in linear time", (_, body) => {
        const started = performance.now();
        rejection(wrap(body));
        expect(performance.now() - started).toBeLessThan(2_000);
    });

    it("rejects invalid UTF-8 bytes", () => {
        const bytes = new Uint8Array([
            ...new TextEncoder().encode(`<svg ${SVG_NS}><text>`),
            0xff,
            0xfe,
            ...new TextEncoder().encode("</text></svg>"),
        ]);
        expect(() => assertSafeSvg(bytes)).toThrow(/UTF-8/);
    });
});
