import { clsx } from "clsx";
import { block } from "../components/block.css";
import { CastShadowFilter, useSvgId } from "../components/svg";
import type { BookCoverProps } from "../contracts";
import { COVER_H, COVER_W, CoverArt, SPINE_W, StandingBook } from "./CoverArt";

export function BookCover({
    bookId,
    variant = "flat",
    className,
}: BookCoverProps) {
    const id = useSvgId();
    if (variant === "flat") {
        return (
            <svg
                className={clsx(block, className)}
                width="100%"
                height="100%"
                viewBox={`0 0 ${COVER_W} ${COVER_H}`}
                aria-hidden="true"
            >
                <CoverArt bookId={bookId} />
            </svg>
        );
    }
    const width = SPINE_W + COVER_W + 20;
    return (
        <svg
            className={clsx(block, className)}
            width="100%"
            height="100%"
            viewBox={`0 0 ${width} ${COVER_H + 18}`}
            aria-hidden="true"
        >
            <defs>
                <CastShadowFilter
                    id={`${id}s`}
                    blur={4}
                    opacity={0.4}
                    color="#000"
                />
            </defs>
            <ellipse
                cx={width / 2 + 4}
                cy={COVER_H + 8}
                rx={(SPINE_W + COVER_W) / 2}
                ry="5"
                filter={`url(#${id}s)`}
            />
            <g transform="translate(6 4)">
                <StandingBook bookId={bookId} />
            </g>
        </svg>
    );
}
