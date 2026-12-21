import { useId } from "react";

/** Prefix for gradient/clip ids: `useId` output is not a safe `url(#…)` fragment. */
export function useSvgId(): string {
    return `a${useId().replace(/[^\w-]/g, "")}`;
}

/** Flattens whatever it filters into a soft, tinted cast shadow. */
export function CastShadowFilter({
    id,
    blur,
    opacity,
    color = "#4a3220",
}: {
    id: string;
    blur: number;
    opacity: number;
    color?: string;
}) {
    return (
        <filter id={id} x="-30%" y="-30%" width="160%" height="160%">
            <feFlood floodColor={color} floodOpacity={opacity} />
            <feComposite in2="SourceAlpha" operator="in" />
            <feGaussianBlur stdDeviation={blur} />
        </filter>
    );
}
