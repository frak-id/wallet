import { type BookId, books } from "@/data/books";
import { fonts } from "@/shell/device.css";
import { useSvgId } from "../components/svg";
import { motifs } from "./motifs";

/** Cover width and height in its own units. */
export const COVER_W = 200;
export const COVER_H = 300;
/** Standing book: the cover plus the spine to its left. */
export const SPINE_W = 16;

const condensed =
    '"Impact", "Haettenschweiler", "Arial Narrow", "Helvetica Neue", sans-serif';

/** Splits words over the fewest lines of at most `maxChars`, as evenly as greedy allows. */
function wrap(text: string, maxChars: number): string[] {
    const count = Math.ceil(text.length / maxChars);
    const limit = Math.ceil(text.length / count);
    const lines: string[] = [];
    for (const word of text.split(" ")) {
        const last = lines[lines.length - 1];
        if (last !== undefined && last.length + 1 + word.length <= limit) {
            lines[lines.length - 1] = `${last} ${word}`;
        } else {
            lines.push(word);
        }
    }
    return lines;
}

type LineProps = {
    y: number;
    size: number;
    text: string;
    fill: string;
    font: string;
    weight?: number;
    /** Average glyph advance, in em: the line is forced to that width so any fallback font fits. */
    advance: number;
    opacity?: number;
};

function Line({
    y,
    size,
    text,
    fill,
    font,
    weight = 400,
    advance,
    opacity,
}: LineProps) {
    return (
        <text
            x={COVER_W / 2}
            y={y}
            fontSize={size}
            fontFamily={font}
            fontWeight={weight}
            fill={fill}
            opacity={opacity}
            textAnchor="middle"
            textLength={text.length * size * advance}
            lengthAdjust="spacingAndGlyphs"
        >
            {text}
        </text>
    );
}

/** Small publisher mark: a ring and the imprint in tiny caps. */
function Imprint({ y, text, fill }: { y: number; text: string; fill: string }) {
    const label = text.toUpperCase();
    const width = label.length * 6.5 * 0.7;
    return (
        <>
            <circle
                cx={COVER_W / 2 - width / 2 - 7}
                cy={y - 2.4}
                r="3"
                fill="none"
                stroke={fill}
                strokeWidth="1.1"
                opacity="0.8"
            />
            <Line
                y={y}
                size={6.5}
                text={label}
                fill={fill}
                font={fonts.inter}
                weight={600}
                advance={0.7}
                opacity={0.8}
            />
        </>
    );
}

/** The front cover on a 200x300 canvas, as a group to place anywhere. */
export function CoverArt({ bookId }: { bookId: BookId }) {
    const id = useSvgId();
    const { title, author, imprint, genre, cover } = books[bookId];
    const { paper, ink, accent, motif } = cover;
    const Motif = motifs[motif];
    const thriller = genre === "thriller";

    if (thriller) {
        const lines = wrap(title.toUpperCase(), 13);
        const longest = Math.max(...lines.map((line) => line.length));
        const size = Math.min(40, 172 / (longest * 0.5));
        const name = author.toUpperCase();
        return (
            <>
                <defs>
                    <clipPath id={`${id}c`}>
                        <rect width={COVER_W} height={COVER_H} />
                    </clipPath>
                </defs>
                <rect width={COVER_W} height={COVER_H} fill={paper} />
                <g clipPath={`url(#${id}c)`}>
                    <g transform="translate(0 100)">
                        <Motif
                            id={id}
                            paper={paper}
                            ink={ink}
                            accent={accent}
                        />
                    </g>
                </g>
                {lines.map((line, index) => (
                    <Line
                        key={line}
                        y={60 + index * size * 1.02}
                        size={size}
                        text={line}
                        fill={ink}
                        font={condensed}
                        weight={800}
                        advance={0.5}
                    />
                ))}
                <Line
                    y={278}
                    size={Math.min(26, 172 / (name.length * 0.5))}
                    text={name}
                    fill={ink}
                    font={condensed}
                    weight={800}
                    advance={0.5}
                />
                <Imprint y={293} text={imprint} fill={ink} />
            </>
        );
    }

    const lines = wrap(title, 12);
    return (
        <>
            <defs>
                <clipPath id={`${id}c`}>
                    <rect width="200" height="150" />
                </clipPath>
            </defs>
            <rect width={COVER_W} height={COVER_H} fill={paper} />
            <rect
                x="8"
                y="8"
                width="184"
                height="284"
                fill="none"
                stroke={ink}
                strokeOpacity="0.4"
                strokeWidth="0.8"
            />
            <g
                transform="translate(14 24) scale(0.86)"
                clipPath={`url(#${id}c)`}
            >
                <Motif id={id} paper={paper} ink={ink} accent={accent} />
            </g>
            {lines.map((line, index) => (
                <Line
                    key={line}
                    y={190 + index * 25}
                    size={21}
                    text={line}
                    fill={ink}
                    font={fonts.serif}
                    weight={600}
                    advance={0.5}
                />
            ))}
            <path d="M90 256h20" stroke={accent} strokeWidth="1.4" />
            <Line
                y={248}
                size={9}
                text={author.toUpperCase()}
                fill={ink}
                font={fonts.inter}
                weight={600}
                advance={0.8}
                opacity={0.85}
            />
            <Imprint y={278} text={imprint} fill={ink} />
        </>
    );
}

/** Cover with its spine, as a group of `SPINE_W + COVER_W` by `COVER_H`. */
export function StandingBook({ bookId }: { bookId: BookId }) {
    const id = useSvgId();
    const { title, cover } = books[bookId];
    return (
        <>
            <defs>
                <linearGradient id={`${id}h`} x1="0" x2="1">
                    <stop offset="0" stopColor="#000" stopOpacity="0.28" />
                    <stop offset="0.06" stopColor="#fff" stopOpacity="0.12" />
                    <stop offset="0.14" stopColor="#000" stopOpacity="0" />
                </linearGradient>
            </defs>
            <path
                d={`M0 8L${SPINE_W} 0V${COVER_H}L0 ${COVER_H - 8}Z`}
                fill={cover.paper}
            />
            <path
                d={`M0 8L${SPINE_W} 0V${COVER_H}L0 ${COVER_H - 8}Z`}
                fill="#000"
                opacity="0.3"
            />
            <path d={`M0 36L${SPINE_W} 30v5L0 41Z`} fill={cover.accent} />
            <g transform={`translate(${SPINE_W / 2 + 1} 150) rotate(90)`}>
                <text
                    fontSize="7"
                    fontFamily={fonts.inter}
                    fontWeight="700"
                    fill={cover.ink}
                    textAnchor="middle"
                    opacity="0.9"
                >
                    {title.toUpperCase()}
                </text>
            </g>
            <g transform={`translate(${SPINE_W} 0)`}>
                <CoverArt bookId={bookId} />
                <rect width={COVER_W} height={COVER_H} fill={`url(#${id}h)`} />
            </g>
        </>
    );
}
