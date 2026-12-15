// Every function here is serialised into the page by `page.evaluate`: it may use
// nothing from this module's scope, so each one carries its own helpers.

export type Wrapper = {
    focusedBorder: string;
    idleBorder: string;
    borderWidth: number;
    background: string[];
    focusedShadow: string;
    idleShadow: string;
    outerBackground: string[];
};

export type StopFacts = {
    who: string;
    focusVisible: boolean;
    outline: { width: number; style: string; color: string; offset: number };
    outlineClipped: boolean;
    boxShadow: string;
    idle: { outline: string; boxShadow: string };
    parentBackground: string[];
    fill: string;
    wrappers: Wrapper[];
};

declare global {
    interface Window {
        __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } };
    }
}

/** The Storybook render phase, or undefined before the preview has started one. */
export function readRenderPhase() {
    return window.__STORYBOOK_PREVIEW__?.currentRender?.phase;
}

/** Runs in the page: how far the story's content spills out of the root's own box, on either side. */
export function readOverflow() {
    const root = document.querySelector("#storybook-root");
    if (!root) return null;
    const box = root.getBoundingClientRect();
    const blame = (spilled: Element[]) => {
        const deepest = spilled.find(
            (el) => !spilled.some((o) => o !== el && el.contains(o))
        );
        return deepest
            ? ` (<${deepest.tagName.toLowerCase()}> "${deepest.textContent?.trim().slice(0, 30)}")`
            : "";
    };
    const problems: string[] = [];
    const right = root.scrollWidth - root.clientWidth;
    if (right > 0) {
        const wide = [...root.querySelectorAll("*")].filter(
            (el) => el.getBoundingClientRect().right > box.right + 1
        );
        problems.push(`content is ${right}px wider than its box${blame(wide)}`);
    }
    // scrollWidth leaves out content pushed past the left edge, so boxes measure that side.
    const edge = box.left + root.clientLeft;
    const pushed: Element[] = [];
    let left = 0;
    const visit = (parent: Element) => {
        for (const el of parent.children) {
            const cs = getComputedStyle(el);
            if (cs.clip === "rect(0px, 0px, 0px, 0px)") continue;
            const r = el.getBoundingClientRect();
            // `display: contents` and empty boxes report a rect at the origin.
            if ((r.width > 0 || r.height > 0) && edge - r.left > 1) {
                pushed.push(el);
                left = Math.max(left, Math.round(edge - r.left));
            }
            if (cs.overflowX === "visible") visit(el);
        }
    };
    visit(root);
    if (left > 0)
        problems.push(
            `content spills ${left}px past the left of its box${blame(pushed)}`
        );
    return problems.length > 0 ? problems.join("; ") : null;
}

/** Runs in the page: reads what the element Tab just focused looks like. */
export function readFocus(): StopFacts | "left" | "repeat" {
    const root = document.querySelector("#storybook-root");
    const el = document.activeElement;
    if (!root || !(el instanceof HTMLElement) || !root.contains(el))
        return "left";
    // A multi-segment field (time, date) is one element with several stops, and
    // refocusing it below would jump back to its first segment.
    if ("checksInspected" in el.dataset) return "repeat";
    el.dataset.checksInspected = "";

    const backgroundStack = (from: Element | null) => {
        const stack: string[] = [];
        for (let n = from; n; n = n.parentElement) {
            const color = getComputedStyle(n).backgroundColor;
            if (color !== "rgba(0, 0, 0, 0)" && color !== "transparent")
                stack.push(color);
        }
        return stack;
    };

    const chain: HTMLElement[] = [];
    for (let n = el.parentElement; n && n !== root; n = n.parentElement)
        chain.push(n);
    const borders = () => chain.map((n) => getComputedStyle(n).borderColor);
    const shadows = () => chain.map((n) => getComputedStyle(n).boxShadow);

    const cs = getComputedStyle(el);
    const outline = {
        width: Number.parseFloat(cs.outlineWidth),
        style: cs.outlineStyle,
        color: cs.outlineColor,
        offset: Number.parseFloat(cs.outlineOffset),
    };
    const reach = Math.max(outline.width + outline.offset, 0);
    const own = el.getBoundingClientRect();
    // An outline drawn outside the element is cut by any ancestor that clips overflow.
    const outlineClipped = chain.some((n) => {
        const style = getComputedStyle(n);
        if (
            ![style.overflowX, style.overflowY].some(
                (v) => v === "hidden" || v === "clip"
            )
        )
            return false;
        const box = n.getBoundingClientRect();
        return (
            own.left - reach < box.left ||
            own.top - reach < box.top ||
            own.right + reach > box.right ||
            own.bottom + reach > box.bottom
        );
    });
    const { boxShadow } = cs;
    // WebKit focuses a time or date field's inner segment, so the input never matches :focus-visible.
    const focusVisible = el.matches(
        ':focus-visible, input:is([type="time"], [type="date"], [type="datetime-local"])'
    );
    const focusedBorders = borders();
    const focusedShadows = shadows();
    el.blur();
    const idleBorders = borders();
    const idleShadows = shadows();
    const idleStyle = getComputedStyle(el);
    const idle = {
        outline: `${idleStyle.outlineStyle} ${Number.parseFloat(idleStyle.outlineWidth)}px ${idleStyle.outlineColor}`,
        boxShadow: idleStyle.boxShadow,
    };
    el.focus();

    return {
        who: `<${el.tagName.toLowerCase()}> "${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? ""}"`,
        focusVisible,
        outline,
        outlineClipped,
        boxShadow,
        idle,
        parentBackground: backgroundStack(el.parentElement),
        fill: cs.backgroundColor,
        wrappers: chain.map((n, i) => ({
            focusedBorder: focusedBorders[i],
            idleBorder: idleBorders[i],
            borderWidth: Number.parseFloat(getComputedStyle(n).borderTopWidth),
            background: backgroundStack(n),
            focusedShadow: focusedShadows[i],
            idleShadow: idleShadows[i],
            outerBackground: backgroundStack(n.parentElement),
        })),
    };
}

/** Runs in the page: the ring a pointer press left on `el`, or null when there is none. */
export function readPointerRing(el: Element) {
    if (!(el instanceof HTMLElement) || el !== document.activeElement)
        return null;
    const paint = () => {
        const cs = getComputedStyle(el);
        const outline =
            cs.outlineStyle === "none" ||
            Number.parseFloat(cs.outlineWidth) === 0 ||
            /rgba\(.*,\s*0\)|transparent/.test(cs.outlineColor)
                ? "none"
                : `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`;
        return `outline ${outline}, box-shadow ${cs.boxShadow}`;
    };
    const focused = paint();
    el.blur();
    const idle = paint();
    return focused === idle ? null : `${focused} (idle: ${idle})`;
}

/**
 * Runs in the page: text cut off by an `overflow: hidden` box with no ellipsis
 * or line clamp, or spilling out of a fixed-height box. Horizontal spill is the
 * overflow check's job.
 */
export function readClipping() {
    const root = document.querySelector("#storybook-root");
    if (!root) return null;
    const hides = (v: string) => v === "hidden" || v === "clip";
    const textRects = (box: Element) => {
        const rects: DOMRect[] = [];
        const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
            // A textarea's value is a text node the browser does not lay out.
            if (!t.textContent?.trim() || t.parentElement?.closest("textarea"))
                continue;
            const range = document.createRange();
            range.selectNodeContents(t);
            rects.push(range.getBoundingClientRect());
        }
        return rects;
    };
    const cutSides = (
        box: Element,
        r: DOMRect,
        horizontal: boolean,
        vertical: boolean,
        tolerance: number
    ) => {
        const outer = box.getBoundingClientRect();
        const left = outer.left + box.clientLeft;
        const top = outer.top + box.clientTop;
        return Object.entries({
            left: left - r.left,
            right: r.right - (left + box.clientWidth),
            top: top - r.top,
            bottom: r.bottom - (top + box.clientHeight),
        })
            .filter(
                ([side, px]) =>
                    px > tolerance &&
                    (side === "left" || side === "right"
                        ? horizontal
                        : vertical)
            )
            .map(([side, px]) => `${Math.round(px)}px ${side}`);
    };
    const clipMode = (box: Element) => {
        // SVG text (chart labels) is positioned freely; it has no box to stay in.
        if (box instanceof SVGElement) return null;
        const cs = getComputedStyle(box);
        // Visually hidden text (`clip: rect(0 0 0 0)`) is a 1px box on purpose.
        if (cs.clip === "rect(0px, 0px, 0px, 0px)") return null;
        const x = hides(cs.overflowX) && cs.textOverflow !== "ellipsis";
        const y = hides(cs.overflowY) && cs.webkitLineClamp === "none";
        if (x || y) return { x, y, tolerance: 1, verb: "cuts its text off" };
        // Under half a line is fallback-font glyph overshoot, which differs by OS.
        const halfLine = Number.parseFloat(cs.fontSize) / 2;
        // An inline box has no height to spill out of; Firefox still gives it a scrollHeight.
        if (
            cs.display !== "inline" &&
            cs.overflowY === "visible" &&
            box.scrollHeight > box.clientHeight + 1
        )
            return {
                x: false,
                y: true,
                tolerance: halfLine,
                verb: "lets its text spill",
            };
        return null;
    };
    const cutOff = (box: Element) => {
        const mode = clipMode(box);
        if (!mode) return null;
        for (const r of textRects(box)) {
            const cut = cutSides(box, r, mode.x, mode.y, mode.tolerance);
            if (cut.length > 0)
                return `${box.tagName.toLowerCase()} ${mode.verb} by ${cut.join(", ")}`;
        }
        return null;
    };
    // Deepest first, so the box that is too small is blamed, not its ancestors.
    for (const box of [root, ...root.querySelectorAll("*")].reverse()) {
        const detail = cutOff(box);
        if (detail) return detail;
    }
    return null;
}

/** Runs in the page: what is wrong with an open overlay in the viewport. */
export function readOverlay(el: Element) {
    const problems: string[] = [];
    const box = el.getBoundingClientRect();
    const { innerWidth, innerHeight } = window;
    if (box.left < 0 || box.right > innerWidth)
        problems.push(
            `spans ${Math.round(box.left)}..${Math.round(box.right)}px of a ${innerWidth}px viewport`
        );
    if (box.bottom > innerHeight + 1)
        problems.push(
            `ends ${Math.round(box.bottom - innerHeight)}px below the viewport`
        );
    // Visually hidden text (`clip: rect(0 0 0 0)`) is a 1px box on purpose.
    const clipped = (n: Element) =>
        getComputedStyle(n).clip === "rect(0px, 0px, 0px, 0px)";
    const all = [el, ...el.querySelectorAll("*")];
    if (all.some((n) => n.scrollWidth > n.clientWidth + 1 && !clipped(n)))
        problems.push("content is wider than its box");
    // scrollWidth leaves out content pushed past the left edge, so boxes measure that side.
    const pushedLeft = (n: Element) => {
        const parent = n.parentElement;
        if (!parent || !el.contains(parent) || clipped(n)) return false;
        const r = n.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return false;
        const p = parent.getBoundingClientRect();
        return r.left < p.left + parent.clientLeft - 1;
    };
    if (all.some(pushedLeft))
        problems.push("content spills past the left of its box");
    if (!el.contains(document.activeElement))
        problems.push("focus did not move into it");
    return problems;
}
