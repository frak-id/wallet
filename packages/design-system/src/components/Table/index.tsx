import clsx from "clsx";
import { type ComponentProps, createContext, useContext } from "react";
import {
    cell,
    headerCell,
    table,
    tablePlain,
    wrapper,
    wrapperPlain,
} from "./table.css";

type Align = "left" | "center" | "right";
type TableVariant = "default" | "plain";

const TableVariantContext = createContext<TableVariant>("default");

type TableProps = ComponentProps<"table"> & {
    variant?: TableVariant;
    /** Class for the scrolling wrapper around the `<table>`, bordered unless plain. */
    wrapperClassName?: string;
};

/**
 * Data table styled to the design-system table spec: bordered 12px-radius
 * wrapper, 48px tertiary header row, 56px rows with subtle dividers.
 * `variant="plain"` drops the frame, fills and dividers for a compact table inside a card.
 * Compose with `TableHeader`/`TableBody`/`TableRow`/`TableHead`/`TableCell`.
 */
export function Table({
    variant = "default",
    wrapperClassName,
    className,
    ...rest
}: TableProps) {
    const plain = variant === "plain";
    return (
        <TableVariantContext.Provider value={variant}>
            <div
                className={clsx(
                    plain ? wrapperPlain : wrapper,
                    wrapperClassName
                )}
            >
                <table
                    className={clsx(plain ? tablePlain : table, className)}
                    {...rest}
                />
            </div>
        </TableVariantContext.Provider>
    );
}

export function TableHeader(props: ComponentProps<"thead">) {
    return <thead {...props} />;
}

export function TableBody(props: ComponentProps<"tbody">) {
    return <tbody {...props} />;
}

export function TableRow(props: ComponentProps<"tr">) {
    return <tr {...props} />;
}

type TableHeadProps = ComponentProps<"th"> & {
    align?: Align;
    /** Shrink the column to its widest content. */
    hug?: boolean;
};

/** Column header by default; pass `scope="row"` for a row header. */
export function TableHead({ align, hug, className, ...rest }: TableHeadProps) {
    const variant = useContext(TableVariantContext);
    return (
        <th
            scope="col"
            className={clsx(headerCell({ variant, align, hug }), className)}
            {...rest}
        />
    );
}

type TableCellProps = ComponentProps<"td"> & {
    align?: Align;
    /** Shrink the column to its widest content. */
    hug?: boolean;
    /** Secondary text color, e.g. empty states. */
    muted?: boolean;
};

export function TableCell({
    align,
    hug,
    muted,
    className,
    ...rest
}: TableCellProps) {
    const variant = useContext(TableVariantContext);
    return (
        <td
            className={clsx(cell({ variant, align, hug, muted }), className)}
            {...rest}
        />
    );
}
