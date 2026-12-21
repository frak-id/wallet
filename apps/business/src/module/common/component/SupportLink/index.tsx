import type { ReactNode } from "react";
import * as styles from "./support-link.css";

const SUPPORT_EMAIL = "hello@frak-labs.com";

/** The support mailto, for a `Trans` slot: the translation supplies the link text. */
export function SupportLink({ children }: { children?: ReactNode }) {
    return (
        <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.supportLink}>
            {children}
        </a>
    );
}
