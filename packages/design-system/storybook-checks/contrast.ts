import type { StopFacts } from "./inPage";

type Rgb = { r: number; g: number; b: number; a: number };

const MIN_RING_CONTRAST = 3;

function parseColor(color: string): Rgb | null {
    const srgb = color.match(/color\(srgb\s+([^)]+)\)/);
    const legacy = color.match(/rgba?\(([^)]+)\)/);
    const m = srgb ?? legacy;
    if (!m) return null;
    const [r, g, b, a = 1] = m[1]
        .split(/[,/\s]+/)
        .filter(Boolean)
        .map(Number);
    const scale = srgb ? 255 : 1;
    return { r: r * scale, g: g * scale, b: b * scale, a };
}

function isVisibleColor(color: string) {
    return color !== "transparent" && (parseColor(color)?.a ?? 1) > 0;
}

/** Composites `color` over an opaque base. */
function over(color: Rgb, base: Rgb): Rgb {
    const mix = (fg: number, bg: number) => fg * color.a + bg * (1 - color.a);
    return {
        r: mix(color.r, base.r),
        g: mix(color.g, base.g),
        b: mix(color.b, base.b),
        a: 1,
    };
}

/** Resolves nearest-first backgrounds into the opaque colour they paint over white. */
function resolveBackground(stack: string[]): Rgb | null {
    let resolved: Rgb = { r: 255, g: 255, b: 255, a: 1 };
    for (const color of [...stack].reverse()) {
        const parsed = parseColor(color);
        if (!parsed) return null;
        resolved = over(parsed, resolved);
    }
    return resolved;
}

function luminance({ r, g, b }: Rgb) {
    const [lr, lg, lb] = [r, g, b].map((channel) => {
        const c = channel / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgb, b: Rgb) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

/** Visible non-inset shadow layers, outermost first, and whether the ring is one layer with no offset or blur. */
function outerShadow(boxShadow: string) {
    const layers = [
        ...boxShadow.matchAll(
            /(rgba?\([^)]*\)|color\([^)]*\))((?:\s+-?[\d.]+px){2,4})(\s+inset)?/g
        ),
    ]
        .filter((m) => !m[3] && isVisibleColor(m[1]))
        .map((m) => {
            const [x, y, blur = 0, spread = 0] = m[2]
                .trim()
                .split(/\s+/)
                .map(Number.parseFloat);
            return {
                color: m[1],
                reach: blur + spread,
                spreadOnly: x === 0 && y === 0 && blur === 0 && spread > 0,
            };
        })
        .sort((a, b) => b.reach - a.reach);
    const ring = layers[0];
    return ring
        ? {
              colors: layers.map((l) => l.color),
              flush: layers.length === 1 && ring.spreadOnly,
          }
        : null;
}

/** A two-tone ring passes when any one band reaches the ratio (WCAG technique C40); bands meet the fill only when flush. */
type Ring = { colors: string[]; background: string[]; flush: boolean };

function findRing(facts: StopFacts): Ring | null {
    const { outline, boxShadow, idle } = facts;
    const background = facts.parentBackground;
    const outlineText = `${outline.style} ${outline.width}px ${outline.color}`;
    const shadow = boxShadow !== idle.boxShadow && outerShadow(boxShadow);
    if (
        !facts.outlineClipped &&
        outline.width > 0 &&
        outline.style !== "none" &&
        isVisibleColor(outline.color) &&
        outlineText !== idle.outline
    )
        return {
            colors: [outline.color, ...(shadow ? shadow.colors : [])],
            background,
            flush: outline.offset <= 0,
        };
    if (shadow) return { ...shadow, background };
    for (const w of facts.wrappers) {
        const ring =
            w.focusedShadow !== w.idleShadow && outerShadow(w.focusedShadow);
        if (ring)
            return { ...ring, background: w.outerBackground, flush: false };
    }
    const wrapper = facts.wrappers.find(
        (w) => w.borderWidth > 0 && w.focusedBorder !== w.idleBorder
    );
    return wrapper
        ? {
              colors: [wrapper.focusedBorder],
              background: wrapper.background,
              flush: false,
          }
        : null;
}

/** A failure message, or null when the stop shows a ring with 3:1 contrast (WCAG 1.4.11). */
export function inspectStop(facts: StopFacts) {
    if (!facts.focusVisible) return "not :focus-visible after Tab";
    const ring = findRing(facts);
    if (!ring)
        return `no focus indicator (outline ${facts.outline.style} ${facts.outline.width}px, box-shadow ${facts.boxShadow})`;
    const background = resolveBackground(ring.background);
    const paints = ring.colors.map(parseColor);
    if (!background || paints.some((p) => !p))
        return `cannot parse ring ${ring.colors.join(", ")} or its background`;
    const against = [{ name: "background", color: background }];
    if (ring.flush && isVisibleColor(facts.fill)) {
        const fill = resolveBackground([facts.fill, ...ring.background]);
        if (fill) against.push({ name: "fill", color: fill });
    }
    const weak = against
        .map(({ name, color }) => ({
            name,
            ratio: Math.max(
                ...paints.map((p) =>
                    p ? contrast(over(p, background), color) : 0
                )
            ),
        }))
        .filter(({ ratio }) => ratio < MIN_RING_CONTRAST)
        .map(({ name, ratio }) => `${ratio.toFixed(2)}:1 against the ${name}`);
    if (weak.length > 0)
        return `ring ${ring.colors.join(" + ")} needs ${MIN_RING_CONTRAST}:1 but has ${weak.join(" and ")}`;
    return null;
}
