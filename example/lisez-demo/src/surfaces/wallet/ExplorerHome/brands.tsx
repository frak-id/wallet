import type { ReactNode } from "react";

export type Brand = {
    id: string;
    name: string;
    letter: string;
    /** Logo disc: background, letter. */
    mark: { background: string; ink: string };
    /** Hero background, drawn behind `art`. */
    gradient: string;
    art: ReactNode;
    /** Cashback on a purchase and reward per recommendation, in euros. */
    cashback: number;
    share: number;
};

const cream = "#fbf1e4";

function Cup() {
    return (
        <g fill="none" stroke={cream} strokeWidth="5" strokeLinecap="round">
            <path
                d="M158 40c-10 12 10 20 0 34M186 36c-10 12 10 20 0 34M214 40c-10 12 10 20 0 34"
                opacity=".55"
            />
            <path
                d="M138 92h84v22c0 22-16 36-42 36s-42-14-42-36V92Z"
                fill={cream}
                stroke="none"
            />
            <path d="M222 100h8c12 0 12 24 0 24h-10" />
            <path d="M118 158h124" />
        </g>
    );
}

function Bottles() {
    return (
        <g>
            <circle cx="268" cy="52" r="30" fill="#f7b79a" opacity=".7" />
            <rect
                x="126"
                y="62"
                width="44"
                height="84"
                rx="10"
                fill="#fff8f2"
            />
            <rect x="138" y="44" width="20" height="22" rx="4" fill="#b2674a" />
            <rect x="134" y="92" width="28" height="20" rx="3" fill="#e9b9a0" />
            <rect
                x="188"
                y="86"
                width="52"
                height="60"
                rx="12"
                fill="#b2674a"
            />
            <rect x="196" y="74" width="36" height="16" rx="4" fill="#fff8f2" />
            <circle cx="214" cy="116" r="9" fill="#fff8f2" opacity=".85" />
        </g>
    );
}

function Sneaker() {
    return (
        <g>
            <path
                d="M96 118c10-4 22-22 30-40l14 6c6 8 16 12 30 12 10 0 18-4 24-12l30 20c26 6 44 12 44 26v8H96Z"
                fill="#fff"
            />
            <path
                d="M96 134h192v12c0 4-3 6-6 6H102c-4 0-6-3-6-6Z"
                fill="#14233a"
            />
            <path
                d="M176 96l36 20M164 104l32 18"
                stroke="#1f4fd8"
                strokeWidth="5"
                strokeLinecap="round"
            />
            <path
                d="M104 120h60"
                stroke="#ff5a36"
                strokeWidth="6"
                strokeLinecap="round"
            />
        </g>
    );
}

export const brands: readonly Brand[] = [
    {
        id: "cafe",
        name: "Café Brume",
        letter: "B",
        mark: { background: "#3b2417", ink: cream },
        gradient: "linear-gradient(150deg, #7a4a2c, #2d1a10)",
        art: <Cup />,
        cashback: 1,
        share: 3,
    },
    {
        id: "skincare",
        name: "Aube Soin",
        letter: "A",
        mark: { background: "#f6dccd", ink: "#8a4a33" },
        gradient: "linear-gradient(150deg, #f8e6da, #e8b79d)",
        art: <Bottles />,
        cashback: 5,
        share: 10,
    },
    {
        id: "sneakers",
        name: "Plume Sneakers",
        letter: "P",
        mark: { background: "#1f4fd8", ink: "#fff" },
        gradient: "linear-gradient(150deg, #6aa0ff, #1f3fae)",
        art: <Sneaker />,
        cashback: 8,
        share: 15,
    },
];
