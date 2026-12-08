import clsx from "clsx";
import type { ReactNode, Ref } from "react";
import type { Sprinkles } from "../../sprinkles.css";
import { Box } from "../Box";
import { textStyles } from "./text.css";

type TextVariant =
    | "display1"
    | "display"
    | "heading1"
    | "heading2"
    | "heading3"
    | "heading4"
    | "heading5"
    | "heading6"
    | "body"
    | "bodySmall"
    | "caption"
    | "label"
    | "overline"
    | "tiny";

type TextTag =
    | "h1"
    | "h2"
    | "h3"
    | "h4"
    | "h5"
    | "h6"
    | "p"
    | "span"
    | "label"
    | "button";

const defaultTagMap: Record<TextVariant, TextTag> = {
    display1: "h1",
    display: "h1",
    heading1: "h1",
    heading2: "h2",
    heading3: "h3",
    heading4: "h4",
    heading5: "h5",
    heading6: "h6",
    body: "p",
    bodySmall: "p",
    caption: "span",
    label: "label",
    overline: "span",
    tiny: "span",
};

const defaultWeightMap: Record<TextVariant, Sprinkles["fontWeight"]> = {
    display1: "bold",
    display: "bold",
    heading1: "bold",
    heading2: "semiBold",
    heading3: "bold",
    heading4: "bold",
    heading5: "bold",
    heading6: "bold",
    body: "regular",
    bodySmall: "regular",
    caption: "regular",
    label: "medium",
    overline: "semiBold",
    tiny: "semiBold",
};

const tagToVariant: Partial<Record<TextTag, TextVariant>> = {
    h1: "heading1",
    h2: "heading2",
    h3: "heading3",
    h4: "heading4",
    h5: "heading5",
    h6: "heading6",
};

type TextProps = {
    variant?: TextVariant;
    color?: Sprinkles["color"];
    weight?: Sprinkles["fontWeight"];
    align?: Sprinkles["textAlign"];
    as?: TextTag;
    children?: ReactNode;
    className?: string;
    title?: string;
    id?: string;
    /** With `as="label"`, the `id` of the field it names. */
    htmlFor?: string;
    onClick?: () => void;
    ref?: Ref<HTMLElement>;
};

/** Typography primitive: `variant` picks the type style, `color` a semantic text colour. */
export function Text({
    variant,
    color,
    weight,
    align,
    as,
    children,
    className,
    title,
    id,
    htmlFor,
    onClick,
    ref,
}: TextProps) {
    const resolvedVariant = variant ?? (as && tagToVariant[as]) ?? "body";
    const tag = as ?? defaultTagMap[resolvedVariant];
    const variantClass = textStyles[resolvedVariant];

    return (
        <Box
            as={tag}
            color={color}
            fontWeight={weight ?? defaultWeightMap[resolvedVariant]}
            textAlign={align}
            className={clsx(variantClass, className) || undefined}
            onClick={onClick}
            ref={ref}
            title={title}
            id={id}
            htmlFor={htmlFor}
        >
            {children}
        </Box>
    );
}
