import type { BookId } from "@/data/books";
import { books } from "@/data/books";
import { COVER_H, COVER_W, SPINE_W, StandingBook } from "../BookCover/CoverArt";
import { CastShadowFilter, useSvgId } from "../components/svg";

const TABLE_Y = 372;
const BOOK_W = SPINE_W + COVER_W;

/** Books leaning on the back wall: [id, centre x, tilt, scale]. */
const FAN: readonly [BookId, number, number, number][] = [
    ["queLaMort", 104, -9, 0.5],
    ["ombresDuMonde", 300, 8, 0.5],
    ["routeDuDiable", 202, 0, 0.62],
];

const STACK: readonly [BookId, number][] = [
    ["pensionItalie", 0],
    ["aRetardement", 1],
    ["commentTeDire", 2],
];

function Standing({
    bookId,
    x,
    tilt,
    scale,
}: {
    bookId: BookId;
    x: number;
    tilt: number;
    scale: number;
}) {
    return (
        <g
            transform={`translate(${x} ${TABLE_Y + 22}) rotate(${tilt}) scale(${scale}) translate(${-BOOK_W / 2} ${-COVER_H})`}
        >
            <StandingBook bookId={bookId} />
        </g>
    );
}

/** A book lying down, seen from the front edge: coloured board, page block, board. */
function Lying({ bookId, level }: { bookId: BookId; level: number }) {
    const { cover, title } = books[bookId];
    const y = TABLE_Y + 38 - (level + 1) * 17;
    return (
        <g>
            <rect x="274" y={y} width="108" height="5" fill={cover.paper} />
            <rect x="274" y={y + 5} width="108" height="8" fill="#f7efe0" />
            <rect
                x="274"
                y={y + 13}
                width="108"
                height="4"
                fill={cover.paper}
            />
            <rect
                x="274"
                y={y}
                width="108"
                height="17"
                fill="#000"
                opacity="0.08"
            />
            <path
                d={`M280 ${y + 2.5}h${Math.min(40, title.length * 2.2)}`}
                stroke={cover.accent}
                strokeWidth="1.4"
            />
        </g>
    );
}

/** The month's best-sellers leaning on a wall behind a table, a stack beside them. */
export function StoreHero() {
    const id = useSvgId();
    return (
        <>
            <defs>
                <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#f3e8d8" />
                    <stop offset="1" stopColor="#e6d2b8" />
                </linearGradient>
                <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#b98458" />
                    <stop offset="1" stopColor="#8b5e3c" />
                </linearGradient>
                <radialGradient id={`${id}g`} cx="0.2" cy="0.05" r="0.9">
                    <stop offset="0" stopColor="#ffe0ae" stopOpacity="0.5" />
                    <stop offset="1" stopColor="#ffe0ae" stopOpacity="0" />
                </radialGradient>
                <CastShadowFilter
                    id={`${id}s`}
                    blur={6}
                    opacity={0.35}
                    color="#3b2414"
                />
            </defs>
            <rect width="400" height="500" fill={`url(#${id}w)`} />
            <path d="M60 0h70l60 372h-70Z" fill="#fff6e4" opacity="0.35" />
            <rect
                y={TABLE_Y}
                width="400"
                height={500 - TABLE_Y}
                fill={`url(#${id}t)`}
            />
            <rect y={TABLE_Y} width="400" height="4" fill="#d9a974" />
            <g stroke="#7a4f30" strokeOpacity="0.3" fill="none">
                <path d="M0 410q120-6 240 0t160-2M0 440q100 5 200 0t200 2M0 472q140-5 280 0t120 0" />
            </g>
            <g filter={`url(#${id}s)`}>
                <ellipse cx="202" cy={TABLE_Y + 22} rx="130" ry="8" />
                <rect x="274" y={TABLE_Y + 16} width="112" height="24" />
            </g>
            {FAN.map(([bookId, x, tilt, scale]) => (
                <Standing
                    key={bookId}
                    bookId={bookId}
                    x={x}
                    tilt={tilt}
                    scale={scale}
                />
            ))}
            {STACK.map(([bookId, level]) => (
                <Lying key={bookId} bookId={bookId} level={level} />
            ))}
            <g transform={`translate(330 ${TABLE_Y + 38 - 3 * 17 - 14})`}>
                <ellipse
                    cx="0"
                    cy="12"
                    rx="22"
                    ry="5"
                    fill="#fff"
                    opacity="0.9"
                />
                <path d="M-14 -6h28l-3 18h-22Z" fill="#fff" />
                <ellipse cx="0" cy="-6" rx="14" ry="3.4" fill="#4a2c1b" />
                <path
                    d="M14 -2q10 0 8 8q-2 4-9 3"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="3"
                />
            </g>
            <rect width="400" height="500" fill={`url(#${id}g)`} />
        </>
    );
}
