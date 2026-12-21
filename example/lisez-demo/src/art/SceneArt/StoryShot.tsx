import { heroBookId } from "@/data/books";
import { personas } from "@/data/personas";
import { COVER_H, COVER_W, SPINE_W, StandingBook } from "../BookCover/CoverArt";
import { CastShadowFilter, useSvgId } from "../components/svg";

const BOKEH: readonly [number, number, number][] = [
    [40, 70, 16],
    [96, 40, 10],
    [300, 58, 20],
    [330, 140, 12],
    [20, 190, 12],
    [250, 28, 9],
    [338, 250, 16],
    [62, 300, 9],
];

const WINDOWS = [0, 1, 2, 3];

function Steam() {
    return (
        <g
            stroke="#fff"
            strokeOpacity="0.5"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
        >
            <path d="M0 -4q-6-10 0-18t0-16" />
            <path d="M12 -2q-6-10 0-16t0-14" />
        </g>
    );
}

function Cup() {
    return (
        <g transform="translate(86 590)">
            <ellipse cx="0" cy="12" rx="56" ry="13" fill="#f4eadb" />
            <ellipse cx="0" cy="9" rx="46" ry="9" fill="#e4d5be" />
            <path d="M-34 -28h68l-6 40q-1 8-9 8h-38q-8 0-9-8Z" fill="#fbf5ea" />
            <path
                d="M34 -20q22 0 20 16t-26 14"
                fill="none"
                stroke="#fbf5ea"
                strokeWidth="6"
                strokeLinecap="round"
            />
            <ellipse cx="0" cy="-28" rx="34" ry="8" fill="#e9dcc7" />
            <ellipse cx="0" cy="-27" rx="29" ry="6.4" fill="#4a2a18" />
            <ellipse
                cx="-6"
                cy="-28"
                rx="12"
                ry="2.4"
                fill="#b98259"
                opacity="0.7"
            />
            <g transform="translate(-8 -34)">
                <Steam />
            </g>
        </g>
    );
}

/** Camille's story: the hero book held up on a café terrace in golden-hour light. */
export function StoryShot() {
    const id = useSvgId();
    const { skin } = personas.camille.look;
    const bookScale = 1.02;
    const bookW = (SPINE_W + COVER_W) * bookScale;
    const bookH = COVER_H * bookScale;
    const bookX = 180 - bookW / 2;
    const bookY = 92;
    return (
        <>
            <defs>
                <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#f6c07e" />
                    <stop offset="0.55" stopColor="#e79a62" />
                    <stop offset="1" stopColor="#a8664a" />
                </linearGradient>
                <radialGradient id={`${id}g`} cx="0.85" cy="0.15" r="0.9">
                    <stop offset="0" stopColor="#fff0c4" stopOpacity="0.8" />
                    <stop offset="1" stopColor="#ffd08a" stopOpacity="0" />
                </radialGradient>
                <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#e9dcc8" />
                    <stop offset="1" stopColor="#c8b59a" />
                </linearGradient>
                <filter id={`${id}b`}>
                    <feGaussianBlur stdDeviation="5" />
                </filter>
                <CastShadowFilter
                    id={`${id}s`}
                    blur={9}
                    opacity={0.4}
                    color="#2a1408"
                />
            </defs>
            <rect width="360" height="640" fill={`url(#${id}k)`} />
            <g filter={`url(#${id}b)`}>
                <rect x="-20" y="150" width="190" height="400" fill="#c98a66" />
                <rect x="170" y="110" width="210" height="440" fill="#dca678" />
                {WINDOWS.map((row) => (
                    <g key={row} fill="#fbd791" opacity="0.8">
                        <rect
                            x="14"
                            y={180 + row * 78}
                            width="34"
                            height="48"
                        />
                        <rect
                            x="76"
                            y={180 + row * 78}
                            width="34"
                            height="48"
                        />
                        <rect
                            x="214"
                            y={140 + row * 78}
                            width="34"
                            height="48"
                        />
                        <rect
                            x="280"
                            y={140 + row * 78}
                            width="34"
                            height="48"
                        />
                    </g>
                ))}
                <path d="M-20 130h210v26H-20Z" fill="#9d3f35" />
                <path d="M170 90h210v26H170Z" fill="#7d3a30" />
            </g>
            <g fill="#ffe3a0" opacity="0.55" filter={`url(#${id}b)`}>
                {BOKEH.map(([cx, cy, r]) => (
                    <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
                ))}
            </g>
            <rect width="360" height="640" fill={`url(#${id}g)`} />
            <g filter={`url(#${id}s)`} transform="translate(8 12)">
                <rect x={bookX} y={bookY} width={bookW} height={bookH} />
            </g>
            <g
                transform={`translate(${bookX} ${bookY}) rotate(-3 ${bookW / 2} ${bookH}) scale(${bookScale})`}
            >
                <StandingBook bookId={heroBookId} />
            </g>
            <path d="M-10 530q190-18 380 0V650H-10Z" fill={`url(#${id}t)`} />
            <path
                d="M-10 530q190-18 380 0"
                stroke="#fff6e4"
                strokeWidth="2"
                fill="none"
            />
            <Cup />
            <path
                d="M196 660L212 484Q246 470 284 484L300 660Z"
                fill="#a5b79c"
            />
            <path
                d="M222 486Q240 430 250 400L276 408Q272 450 272 482Z"
                fill={skin}
            />
            <path
                d="M262 430Q254 404 242 384"
                stroke={skin}
                strokeWidth="22"
                strokeLinecap="round"
                fill="none"
            />
            <ellipse
                cx="241"
                cy="380"
                rx="4.5"
                ry="6.5"
                fill="#fff"
                opacity="0.4"
                transform="rotate(-28 241 380)"
            />
            <path
                d="M212 484Q246 470 284 484v12Q246 484 210 498Z"
                fill="#7f9478"
            />
        </>
    );
}
