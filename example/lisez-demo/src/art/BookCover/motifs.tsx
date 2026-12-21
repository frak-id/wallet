import type { ReactNode } from "react";
import type { CoverMotif } from "@/data/books";

/** Every motif draws on a 200x150 box with the cover's own palette. */
type MotifProps = {
    id: string;
    paper: string;
    ink: string;
    accent: string;
};

/** Zig-zag pine silhouette: apex at (x, base - h), four tiers, a short trunk. */
function pinePath(x: number, base: number, h: number, w: number): string {
    const right: [number, number][] = [];
    let prev: [number, number] | undefined;
    for (let tier = 0; tier < 4; tier++) {
        const bottom = base - h + h * (0.28 + tier * 0.22);
        const half = (w / 2) * (0.45 + tier * 0.18);
        if (prev) right.push([prev[0] * 0.4, prev[1]]);
        right.push([half, bottom]);
        prev = [half, bottom];
    }
    const [lastHalf, lastBottom] = prev ?? [0, base];
    right.push([lastHalf * 0.4, lastBottom], [2, lastBottom], [2, base]);
    const points = [
        ...right.map(([dx, y]) => `${x + dx} ${y}`),
        ...[...right].reverse().map(([dx, y]) => `${x - dx} ${y}`),
    ];
    return `M${x} ${base - h}L${points.join("L")}Z`;
}

const PINES: readonly [number, number, number][] = [
    [-2, 56, 28],
    [16, 66, 30],
    [36, 48, 22],
    [54, 62, 28],
    [78, 52, 24],
    [98, 70, 30],
    [122, 56, 26],
    [142, 66, 30],
    [166, 50, 24],
    [184, 60, 28],
    [202, 46, 22],
];

const FAR_PINES: readonly [number, number, number][] = [
    [8, 40, 20],
    [46, 36, 18],
    [88, 42, 20],
    [112, 34, 18],
    [156, 40, 20],
    [194, 36, 18],
];

function Forest({ id, ink, accent }: MotifProps) {
    const trees = (
        <>
            <g opacity="0.55">
                {FAR_PINES.map(([x, h, w]) => (
                    <path key={x} d={pinePath(x, 70, h, w)} />
                ))}
            </g>
            {PINES.map(([x, h, w]) => (
                <path key={x} d={pinePath(x, 70, h, w)} />
            ))}
        </>
    );
    return (
        <>
            <defs>
                <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={ink} stopOpacity="0" />
                    <stop offset="0.7" stopColor={ink} stopOpacity="0.32" />
                    <stop offset="1" stopColor={ink} stopOpacity="0" />
                </linearGradient>
                <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={accent} stopOpacity="0.95" />
                    <stop offset="1" stopColor={accent} stopOpacity="0" />
                </linearGradient>
                <filter id={`${id}b`}>
                    <feGaussianBlur stdDeviation="1.2" />
                </filter>
            </defs>
            <rect y="70" width="200" height="80" fill={`url(#${id}w)`} />
            <g
                fill={accent}
                opacity="0.6"
                filter={`url(#${id}b)`}
                transform="translate(0 140) scale(1 -1)"
            >
                {trees}
            </g>
            <g fill={accent}>{trees}</g>
            <rect y="48" width="200" height="40" fill={`url(#${id}m)`} />
            <g stroke={ink} strokeOpacity="0.22" strokeLinecap="round">
                <path d="M20 82h60M110 86h70M40 96h50M120 102h56M60 114h70M96 128h40" />
            </g>
        </>
    );
}

function Shore({ id, paper, ink, accent }: MotifProps) {
    return (
        <>
            <defs>
                <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={ink} stopOpacity="0.85" />
                    <stop offset="1" stopColor={ink} />
                </linearGradient>
            </defs>
            <path
                d="M100 72l22-16 18 8 20-12 22 14 18-6v14Z"
                fill={ink}
                opacity="0.22"
            />
            <circle cx="138" cy="60" r="15" fill={accent} />
            <rect y="72" width="200" height="78" fill={`url(#${id}s)`} />
            <g stroke={accent} strokeLinecap="round" strokeWidth="2">
                <path d="M126 80h24M130 88h16M132 96h12M134 104h8M136 112h4" />
            </g>
            <g stroke={paper} strokeOpacity="0.3" strokeLinecap="round">
                <path d="M12 84h46M70 94h40M20 108h56M150 124h40M90 132h50" />
            </g>
            <path
                d="M-4 74V44q22-6 42 8l24 12q16 8 36 10Z"
                fill={ink}
                stroke={paper}
                strokeOpacity="0.15"
            />
            <path d="M12 52V32l9-7 9 7v20Z" fill={ink} />
            <path d="M34 52V22h8v30Z" fill={ink} />
            <path
                d="M17 38h3v5h-3ZM24 38h3v5h-3ZM36 30h4v6h-4Z"
                fill={accent}
            />
        </>
    );
}

function Shutters({ paper, ink, accent }: MotifProps) {
    const slats = [38, 50, 62, 74, 86, 98, 110];
    return (
        <>
            <rect width="200" height="150" fill={accent} opacity="0.85" />
            <rect width="200" height="150" fill={paper} opacity="0.12" />
            <path d="M0 128q50-6 100 0t100 0v22H0Z" fill={ink} opacity="0.15" />
            <rect x="70" y="22" width="60" height="98" fill={ink} />
            <rect x="75" y="27" width="50" height="88" fill="#16222e" />
            <path d="M100 27v88M75 71h50" stroke={paper} strokeWidth="1.6" />
            <rect x="64" y="118" width="72" height="7" fill={paper} />
            {[36, 130].map((x) => (
                <g key={x}>
                    <rect
                        x={x}
                        y="22"
                        width="30"
                        height="98"
                        fill={ink}
                        stroke={paper}
                        strokeOpacity="0.4"
                    />
                    {slats.map((y) => (
                        <path
                            key={y}
                            d={`M${x + 4} ${y}h22`}
                            stroke={paper}
                            strokeOpacity="0.4"
                            strokeWidth="2"
                        />
                    ))}
                </g>
            ))}
            <path
                d="M82 118c-2-8 2-12 8-13 2 5 0 10-3 13ZM118 118c2-8-2-12-8-13-2 5 0 10 3 13Z"
                fill="#5f7a4e"
            />
            <circle cx="92" cy="104" r="3" fill={paper} />
            <circle cx="108" cy="104" r="3" fill={paper} />
        </>
    );
}

function Ginkgo({
    x,
    y,
    r,
    fill,
}: {
    x: number;
    y: number;
    r: number;
    fill: string;
}) {
    return (
        <g transform={`translate(${x} ${y}) rotate(${r})`}>
            <path d="M0 0L-11-17Q0-25 11-17Z" fill={fill} />
            <path d="M0 0v6" stroke={fill} strokeWidth="1.4" />
        </g>
    );
}

function Envelope({ paper, ink, accent }: MotifProps) {
    return (
        <>
            <rect width="200" height="150" fill={accent} opacity="0.55" />
            <rect
                x="34"
                y="38"
                width="132"
                height="82"
                rx="3"
                fill="#fffaf5"
                stroke={ink}
                strokeWidth="1.4"
            />
            <path
                d="M34 118l46-40M166 118l-46-40"
                stroke={ink}
                strokeOpacity="0.4"
            />
            <path
                d="M34 40l66 48 66-48"
                fill={paper}
                stroke={ink}
                strokeWidth="1.4"
            />
            <circle cx="100" cy="88" r="10" fill={ink} />
            <path
                d="M95 88q5-7 10 0q-5 7-10 0Z"
                fill="none"
                stroke={accent}
                strokeWidth="1.2"
            />
            <Ginkgo x={30} y={34} r={-30} fill={ink} />
            <Ginkgo x={176} y={30} r={25} fill={accent} />
            <Ginkgo x={164} y={136} r={160} fill={ink} />
            <Ginkgo x={24} y={126} r={200} fill={accent} />
        </>
    );
}

function Veil({ paper, ink, accent }: MotifProps) {
    return (
        <>
            <rect width="200" height="150" fill={accent} opacity="0.3" />
            <path
                d="M100 20C60 24 36 70 22 150h156C164 70 140 24 100 20Z"
                fill={paper}
                opacity="0.55"
            />
            <path
                d="M100 20C72 28 58 80 54 150h92C142 80 128 28 100 20Z"
                fill={paper}
                opacity="0.8"
            />
            <path
                d="M100 20C88 36 84 90 86 150M100 20c12 16 16 70 14 130M100 20C66 32 40 80 34 150M100 20c34 12 60 60 66 130"
                stroke={ink}
                strokeOpacity="0.35"
                fill="none"
            />
            <path
                d="M82 20q18-8 36 0"
                stroke={ink}
                strokeWidth="2"
                fill="none"
            />
            <g fill={accent}>
                <circle cx="100" cy="14" r="3.4" />
                <circle cx="88" cy="17" r="2.2" />
                <circle cx="112" cy="17" r="2.2" />
            </g>
        </>
    );
}

function Dusk({ id, ink, accent }: MotifProps) {
    return (
        <>
            <defs>
                <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#1c110b" />
                    <stop offset="1" stopColor={accent} />
                </linearGradient>
            </defs>
            <rect width="200" height="150" fill={`url(#${id}k)`} />
            <circle cx="100" cy="98" r="36" fill={ink} opacity="0.9" />
            <circle
                cx="100"
                cy="98"
                r="50"
                fill="none"
                stroke={ink}
                strokeOpacity="0.4"
            />
            <circle
                cx="100"
                cy="98"
                r="64"
                fill="none"
                stroke={ink}
                strokeOpacity="0.2"
            />
            <path d="M-4 150V112q40-14 80-4t80-2l48 6v38Z" fill="#150b07" />
            <path
                d="M150 112V84M150 90l-10-8M150 94l12-9M122 86q28-14 56 0q-28-6-56 0ZM136 78q14-8 28 0q-14-3-28 0Z"
                stroke="#150b07"
                strokeWidth="2.4"
                fill="#150b07"
            />
        </>
    );
}

function Clock({ paper, ink, accent }: MotifProps) {
    const ticks = Array.from({ length: 12 }, (_, index) => index);
    return (
        <>
            <path
                d="M70 124C40 140 30 120 14 134M130 124c30 16 40-4 56 10"
                stroke={ink}
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
            />
            <circle cx="100" cy="76" r="58" fill={ink} />
            <circle
                cx="100"
                cy="76"
                r="50"
                fill="none"
                stroke={paper}
                strokeOpacity="0.5"
            />
            {ticks.map((tick) => (
                <path
                    key={tick}
                    d={tick % 3 === 0 ? "M100 28v9" : "M100 28v5"}
                    stroke={paper}
                    strokeWidth={tick % 3 === 0 ? 3.5 : 2}
                    transform={`rotate(${tick * 30} 100 76)`}
                    strokeLinecap="round"
                />
            ))}
            <path
                d="M100 76L100 38M100 76L130 94"
                stroke={paper}
                strokeWidth="5"
                strokeLinecap="round"
            />
            <path
                d="M100 76L86 112"
                stroke={accent}
                strokeWidth="2.4"
                strokeLinecap="round"
            />
            <circle cx="100" cy="76" r="5" fill={accent} />
            <rect x="92" y="10" width="16" height="8" rx="2" fill={ink} />
        </>
    );
}

function Globe({ id, ink, accent }: MotifProps) {
    return (
        <>
            <defs>
                <radialGradient id={`${id}g`} cx="0.35" cy="0.3" r="0.8">
                    <stop offset="0" stopColor="#2a6597" />
                    <stop offset="1" stopColor="#0a1f36" />
                </radialGradient>
                <clipPath id={`${id}c`}>
                    <circle cx="100" cy="78" r="52" />
                </clipPath>
            </defs>
            <circle cx="100" cy="78" r="52" fill={`url(#${id}g)`} />
            <g clipPath={`url(#${id}c)`} fill={accent} opacity="0.8">
                <path d="M70 52q10-10 24-6l8 10-6 12-14 4-8 14-10-8Z" />
                <path d="M112 74q14-6 26 2l6 14-10 16-14-4-8-14Z" />
                <path d="M96 30q10-4 20 0l-4 8-14 2Z" />
            </g>
            <g
                fill="none"
                stroke={accent}
                strokeOpacity="0.7"
                clipPath={`url(#${id}c)`}
            >
                <ellipse cx="100" cy="78" rx="22" ry="52" />
                <ellipse cx="100" cy="78" rx="42" ry="52" />
                <path d="M48 78h104M56 54h88M56 102h88" />
            </g>
            <circle
                cx="100"
                cy="78"
                r="52"
                fill="none"
                stroke={accent}
                strokeWidth="2"
            />
            <path
                d="M30 108Q100 150 170 56"
                fill="none"
                stroke={ink}
                strokeWidth="1.4"
                strokeDasharray="3 4"
            />
            <path d="M170 56l-9 2 5 6Z" fill={ink} />
        </>
    );
}

export const motifs: Record<CoverMotif, (props: MotifProps) => ReactNode> = {
    forest: Forest,
    shore: Shore,
    shutters: Shutters,
    envelope: Envelope,
    veil: Veil,
    dusk: Dusk,
    clock: Clock,
    globe: Globe,
};
