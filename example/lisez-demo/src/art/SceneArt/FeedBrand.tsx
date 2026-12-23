import type { BookId } from "@/data/books";
import { COVER_H, COVER_W, CoverArt } from "../BookCover/CoverArt";
import { CastShadowFilter, useSvgId } from "../components/svg";

/** New releases lying on a linen cloth: [id, x, y, rotation, scale]. */
const BOOKS: readonly [BookId, number, number, number, number][] = [
    ["pensionItalie", 40, 70, -10, 0.64],
    ["queLaMort", 150, 52, 4, 0.7],
    ["robeDeMariee", 262, 82, 14, 0.62],
];

const CREMA: readonly [number, number, number][] = [
    [-10, -8, 11],
    [8, 5, 8],
    [-3, 10, 5],
];

function Cup() {
    return (
        <g transform="translate(250 306)">
            <circle r="62" fill="#fffaf2" />
            <circle r="58" fill="#efe4d3" />
            <path
                d="M38 -8q36-6 34 14t-34 12"
                fill="none"
                stroke="#fffaf2"
                strokeWidth="9"
                strokeLinecap="round"
            />
            <circle r="42" fill="#fffaf2" />
            <circle r="35" fill="#3f2314" />
            <circle r="33" fill="#6a3d22" />
            {CREMA.map(([cx, cy, r]) => (
                <circle
                    key={`${cx}-${cy}`}
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="#c18a5c"
                    opacity="0.7"
                />
            ))}
            <path
                d="M-26 -14a30 30 0 0 1 18-14"
                stroke="#fff"
                strokeOpacity="0.5"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
            />
        </g>
    );
}

/** lisez.com's own post: new releases and a coffee, shot from above. */
export function FeedBrand() {
    const id = useSvgId();
    return (
        <>
            <defs>
                <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#f1e8d9" />
                    <stop offset="1" stopColor="#e3d6c1" />
                </linearGradient>
                <CastShadowFilter
                    id={`${id}s`}
                    blur={6}
                    opacity={0.3}
                    color="#3b2a18"
                />
            </defs>
            <rect width="400" height="400" fill={`url(#${id}c)`} />
            <g stroke="#bda98a" strokeOpacity="0.22">
                <path d="M0 40h400M0 90h400M0 140h400M0 190h400M0 240h400M0 290h400M0 340h400M0 390h400" />
                <path d="M30 0v400M90 0v400M150 0v400M210 0v400M270 0v400M330 0v400M390 0v400" />
            </g>
            {BOOKS.map(([bookId, x, y, rotation, scale]) => (
                <g
                    key={bookId}
                    transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}
                >
                    <rect
                        width={COVER_W}
                        height={COVER_H}
                        transform="translate(10 12)"
                        filter={`url(#${id}s)`}
                    />
                    <CoverArt bookId={bookId} />
                </g>
            ))}
            <g filter={`url(#${id}s)`}>
                <circle cx="256" cy="314" r="62" />
            </g>
            <Cup />
            <g
                transform="translate(60 340) rotate(-24)"
                stroke="#2d2a28"
                strokeLinecap="round"
            >
                <path d="M0 0h84" strokeWidth="6" />
                <path d="M84 0l12 0" stroke="#c9a227" strokeWidth="6" />
            </g>
        </>
    );
}
