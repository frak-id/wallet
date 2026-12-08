import type { CSSProperties } from "react";

import { Box } from "../Box";
import { skeleton } from "./skeleton.css";

type SkeletonVariant = "text" | "circle" | "rect";

type SkeletonProps = {
    variant?: SkeletonVariant;
    width?: string | number;
    height?: string | number;
    className?: string;
};

/** Pulsing placeholder for content that is still loading: text line, circle or rectangle. */
export function Skeleton({
    variant = "text",
    width,
    height,
    className,
}: SkeletonProps) {
    const inlineStyle: CSSProperties = {};
    if (width !== undefined)
        inlineStyle.width = typeof width === "number" ? `${width}px` : width;
    if (height !== undefined)
        inlineStyle.height =
            typeof height === "number" ? `${height}px` : height;

    return (
        <Box
            as="span"
            className={
                [skeleton({ variant }), className].filter(Boolean).join(" ") ||
                undefined
            }
            style={inlineStyle}
        />
    );
}
