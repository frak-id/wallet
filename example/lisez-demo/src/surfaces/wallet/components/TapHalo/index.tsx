import type { ReactNode } from "react";
import * as styles from "./tapHalo.css";

/**
 * A ring pulsing around a button or card once `active`, after a beat, to point
 * the presenter at the next tap. The element itself never moves.
 */
export function TapHalo({
    active,
    fill = true,
    shape = "pill",
    children,
}: {
    active: boolean;
    /** Stretches to the parent's width, like a full-width button. */
    fill?: boolean;
    shape?: "pill" | "card";
    children: ReactNode;
}) {
    return (
        <span className={styles.wrapper({ fill })}>
            {children}
            {active && (
                <span className={styles.ring({ shape })} aria-hidden="true" />
            )}
        </span>
    );
}
