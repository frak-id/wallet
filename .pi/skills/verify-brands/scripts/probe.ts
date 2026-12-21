import type { Page } from "@playwright/test";

export type FrakElement = {
    tag: string;
    index: number;
    text: string;
    visible: boolean;
    box: { w: number; h: number };
    html: string;
    reward: boolean;
};
export type Box = { x: number; y: number; width: number; height: number };

const REWARD = /(\d[\d\s.,]*\s*(€|\$|£|%|EUR|USD|GBP))|((€|\$|£)\s*\d)/;
export const showsReward = (text: string) =>
    REWARD.test(text) && !text.includes("{REWARD}");

declare global {
    interface Window {
        __brandCheckFrak?: Element[];
    }
}

/** `withHtml: false` skips the serialisation: the polling loops read only visibility and reward. */
export async function probeElements(
    page: Page,
    withHtml = true
): Promise<FrakElement[]> {
    const raw = await page.evaluate((withHtml) => {
        const found: Element[] = [];
        const walk = (root: Document | ShadowRoot) => {
            for (const el of root.querySelectorAll("*")) {
                if (el.localName.startsWith("frak-")) found.push(el);
                if (el.shadowRoot) walk(el.shadowRoot);
            }
        };
        walk(document);
        // elementBox and hideOverlaps address elements through this one walk.
        window.__brandCheckFrak = found;
        const seen: Record<string, number> = {};
        const sized = (r: DOMRect) => r.width > 0 && r.height > 0;
        // `display: contents` hosts have no box: take the first descendant's, shadow root included.
        const boxOf = (el: Element) => {
            const own = el.getBoundingClientRect();
            if (sized(own)) return own;
            const inside = [
                ...el.querySelectorAll("*"),
                ...(el.shadowRoot?.querySelectorAll("*") ?? []),
            ];
            return (
                inside.map((c) => c.getBoundingClientRect()).find(sized) ?? own
            );
        };
        const textOf = (el: Element) => {
            const shadow = el.shadowRoot?.textContent ?? "";
            // biome-ignore lint/performance/useDomNodeTextContent: the rendered text is what the visitor reads
            const rendered = (el as HTMLElement).innerText;
            const own = rendered || el.textContent || "";
            return `${own} ${shadow}`.replace(/\s+/g, " ").trim().slice(0, 400);
        };
        return found.map((el) => {
            const tag = el.localName;
            seen[tag] = (seen[tag] ?? -1) + 1;
            const r = boxOf(el);
            const style = getComputedStyle(el);
            const shown =
                style.visibility !== "hidden" && style.display !== "none";
            return {
                tag,
                index: seen[tag],
                text: textOf(el),
                visible: sized(r) && shown && !el.closest("[hidden]"),
                box: { w: Math.round(r.width), h: Math.round(r.height) },
                html: withHtml
                    ? el.outerHTML +
                      (el.shadowRoot
                          ? `\n#shadow\n${el.shadowRoot.innerHTML}`
                          : "")
                    : "",
            };
        });
    }, withHtml);
    return raw.map((e) => ({ ...e, reward: showsReward(e.text) }));
}

/** Scrolls the element to mid-viewport, then returns the union of its and its descendants' boxes. */
export async function elementBox(page: Page, tag: string, index: number) {
    return page.evaluate(
        ([t, i]) => {
            const el = window.__brandCheckFrak?.filter(
                (e) => e.localName === t
            )[i as number];
            if (!el) return null;
            el.scrollIntoView({ block: "center", inline: "center" });
            const rects: DOMRect[] = [];
            const collect = (n: Element) => {
                const r = n.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) rects.push(r);
                for (const c of n.children) collect(c);
                if (n.shadowRoot)
                    for (const c of n.shadowRoot.children) collect(c);
            };
            collect(el);
            if (!rects.length) return null;
            const x1 = Math.max(0, Math.min(...rects.map((r) => r.left)));
            const y1 = Math.max(0, Math.min(...rects.map((r) => r.top)));
            const x2 = Math.min(
                innerWidth,
                Math.max(...rects.map((r) => r.right))
            );
            const y2 = Math.min(
                innerHeight,
                Math.max(...rects.map((r) => r.bottom))
            );
            return x2 > x1 && y2 > y1
                ? { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
                : null;
        },
        [tag, index] as const
    );
}

/** Hides (visibility only, never clicks or removes) fixed or sticky overlays covering `box`; `restoreOverlaps` undoes it. */
export async function hideOverlaps(
    page: Page,
    tag: string,
    index: number,
    box: Box
) {
    return page.evaluate(
        ([t, i, b]) => {
            const target = window.__brandCheckFrak?.filter(
                (e) => e.localName === t
            )[i as number];
            const area = b as Box;
            let hidden = 0;
            for (const n of document.querySelectorAll<HTMLElement>("body *")) {
                const pos = getComputedStyle(n).position;
                if (
                    (pos !== "fixed" && pos !== "sticky") ||
                    n.id === "frak-wallet"
                )
                    continue;
                if (target && (n.contains(target) || target.contains(n)))
                    continue;
                const r = n.getBoundingClientRect();
                const overlaps =
                    r.right > area.x &&
                    r.left < area.x + area.width &&
                    r.bottom > area.y &&
                    r.top < area.y + area.height;
                if (!overlaps) continue;
                n.dataset.bcPrevVisibility = n.style.visibility;
                n.style.setProperty("visibility", "hidden", "important");
                hidden++;
            }
            return hidden;
        },
        [tag, index, box] as const
    );
}

export async function restoreOverlaps(page: Page) {
    await page.evaluate(() => {
        for (const n of document.querySelectorAll<HTMLElement>(
            "[data-bc-prev-visibility]"
        )) {
            n.style.visibility = n.dataset.bcPrevVisibility ?? "";
            delete n.dataset.bcPrevVisibility;
        }
    });
}
