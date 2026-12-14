import { Box } from "@frak-labs/design-system/components/Box";
import { Children, isValidElement, type ReactNode } from "react";
import * as styles from "../index.css";

type SlideTextProps = {
    title: string;
    children: ReactNode;
};

/** A slide's title and lines; each line gets the spacer row the compact layout needs. */
export function SlideText({ title, children }: SlideTextProps) {
    return (
        <Box className={styles.slideText}>
            <span className={styles.slideTitle}>{title}</span>
            {Children.toArray(children).map((line, index) => (
                <span
                    key={isValidElement(line) ? line.key : index}
                    className={styles.slideLine}
                >
                    {line}
                </span>
            ))}
        </Box>
    );
}
