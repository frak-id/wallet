import { useLayoutEffect, useState } from "preact/hooks";

/**
 * Whether the widest action's label fits on one line in the text column, beside the gift.
 * scrollWidth catches a label clipped inside a merchant-stretched button; the column is as wide in both layouts.
 */
export function useFitsBesideGift(enabled: boolean, contentKey: string) {
    const [column, columnRef] = useState<HTMLElement | null>(null);
    const [actions, actionsRef] = useState<HTMLElement | null>(null);
    const [fits, setFits] = useState(true);

    useLayoutEffect(() => {
        if (!enabled || !column || !actions) return;
        const buttons = Array.from(
            actions.querySelectorAll<HTMLElement>("a, button")
        );
        const update = () => {
            const widest = Math.max(
                0,
                ...buttons.map((b) => Math.max(b.offsetWidth, b.scrollWidth))
            );
            setFits(widest <= column.clientWidth);
        };
        update();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(update);
        for (const el of [column, ...buttons]) observer.observe(el);
        return () => observer.disconnect();
    }, [enabled, column, actions, contentKey]);

    return { fits: enabled && fits, columnRef, actionsRef };
}
