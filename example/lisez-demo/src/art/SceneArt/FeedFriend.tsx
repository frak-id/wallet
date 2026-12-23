import { useSvgId } from "../components/svg";

const HORIZON = 300;
const WINGS = [0, 1, 2, 3, 4, 5, 6, 7];
const COLUMNS = [0, 1, 2, 3, 4];

const SHIMMER: readonly [number, number, number][] = [
    [272, 316, 38],
    [282, 328, 22],
    [262, 342, 44],
    [286, 358, 18],
    [254, 374, 52],
    [276, 392, 30],
    [60, 340, 30],
    [140, 368, 44],
    [30, 410, 36],
    [150, 450, 50],
];

/** Walkers: [x, y, height]. */
const WALKERS: readonly [number, number, number][] = [
    [96, 392, 34],
    [112, 396, 22],
    [226, 420, 44],
    [338, 380, 26],
];

/** The Place de la Bourse front, stone-coloured with a slate roof and a central pavilion. */
function Facade() {
    return (
        <>
            <rect x="-10" y="252" width="420" height="48" fill="#dcb592" />
            <path
                d="M-10 252l0-14 60-10h100l-10 24ZM250 242l10-14h100l50 10v14Z"
                fill="#5d4a5c"
            />
            <rect x="140" y="226" width="120" height="74" fill="#e4c1a0" />
            <path d="M132 226l68-30 68 30Z" fill="#c99d7d" />
            <path d="M144 222l56-24 56 24Z" fill="#e9c9a9" />
            {COLUMNS.map((index) => (
                <rect
                    key={index}
                    x={150 + index * 24}
                    y="232"
                    width="6"
                    height="68"
                    fill="#f0d5b8"
                />
            ))}
            <path d="M130 226h140v6H130Z" fill="#bb8f70" />
            {WINGS.map((index) => {
                const x = index < 4 ? 6 + index * 32 : 276 + (index - 4) * 32;
                return (
                    <g key={index}>
                        <path
                            d={`M${x} 300v-26a10 10 0 0 1 20 0v26Z`}
                            fill="#6a4a56"
                        />
                        <rect
                            x={x + 6}
                            y="258"
                            width="8"
                            height="10"
                            fill="#ffd9a0"
                            opacity="0.85"
                        />
                    </g>
                );
            })}
            <g fill="#6a4a56">
                {[0, 1, 2, 3].map((index) => (
                    <path
                        key={index}
                        d={`M${154 + index * 24} 300v-24a8 8 0 0 1 16 0v24Z`}
                    />
                ))}
            </g>
        </>
    );
}

/** A friend's post: Bordeaux's miroir d'eau at sunset. */
export function FeedFriend() {
    const id = useSvgId();
    return (
        <>
            <defs>
                <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#3a3b78" />
                    <stop offset="0.35" stopColor="#a1648f" />
                    <stop offset="0.6" stopColor="#f09a7a" />
                    <stop offset="0.8" stopColor="#fbc98a" />
                </linearGradient>
                <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#f5b184" />
                    <stop offset="0.4" stopColor="#b3719a" />
                    <stop offset="1" stopColor="#32315f" />
                </linearGradient>
                <radialGradient id={`${id}s`}>
                    <stop offset="0" stopColor="#fff2c4" />
                    <stop
                        offset="0.25"
                        stopColor="#ffd88f"
                        stopOpacity="0.85"
                    />
                    <stop offset="1" stopColor="#ff9f6b" stopOpacity="0" />
                </radialGradient>
                <filter id={`${id}b`}>
                    <feGaussianBlur stdDeviation="1.4" />
                </filter>
            </defs>
            <rect width="400" height={HORIZON + 4} fill={`url(#${id}k)`} />
            <circle cx="320" cy="250" r="110" fill={`url(#${id}s)`} />
            <g fill="#ffd9b0" opacity="0.5">
                <ellipse cx="90" cy="110" rx="80" ry="4" />
                <ellipse cx="250" cy="150" rx="110" ry="5" />
                <ellipse cx="60" cy="176" rx="60" ry="3" />
            </g>
            <Facade />
            <rect
                y={HORIZON}
                width="400"
                height={500 - HORIZON}
                fill={`url(#${id}r)`}
            />
            <g
                opacity="0.4"
                filter={`url(#${id}b)`}
                transform={`translate(0 ${2 * HORIZON}) scale(1 -1)`}
            >
                <Facade />
            </g>
            <rect
                x="260"
                y={HORIZON + 2}
                width="120"
                height="190"
                fill={`url(#${id}s)`}
                opacity="0.3"
            />
            <g stroke="#ffe2b0" strokeLinecap="round" strokeWidth="1.6">
                {SHIMMER.map(([x, y, w]) => (
                    <path
                        key={`${x}-${y}`}
                        d={`M${x} ${y}h${w}`}
                        opacity={0.35 + (w % 5) / 10}
                    />
                ))}
            </g>
            {WALKERS.map(([x, y, height]) => (
                <g key={x}>
                    <path
                        d={`M${x - 14} ${y + 3}h28`}
                        stroke="#fff0d0"
                        strokeOpacity="0.4"
                        strokeLinecap="round"
                    />
                    <g fill="#2a2140">
                        <circle cx={x} cy={y - height} r={height * 0.1} />
                        <path
                            d={`M${x - height * 0.12} ${y - height * 0.86}h${height * 0.24}l${height * 0.04} ${height * 0.46}l-${height * 0.06} ${height * 0.4}h-${height * 0.08}l-${height * 0.02} -${height * 0.34}l-${height * 0.02} ${height * 0.34}h-${height * 0.08}l-${height * 0.06} -${height * 0.4}Z`}
                        />
                    </g>
                    <path
                        d={`M${x - 3} ${y + 8}q3 ${height * 0.2} 6 0`}
                        stroke="#2a2140"
                        strokeOpacity="0.3"
                        fill="none"
                    />
                </g>
            ))}
        </>
    );
}
