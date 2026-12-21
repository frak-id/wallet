import { type BookId, books } from "./books";

export const merchant = {
    /** Footer spelling; the logo's own alt text reads "Lisez !". */
    name: "Lisez!",
    domain: "lisez.com",
    instagram: "lisez.com",
    /** lisez.com's theme variables (`:root` of its CSS). */
    palette: {
        background: "#f7f2ee",
        text: "#5d4939",
        brand: "#a9100d",
        accent: "#fcb90d",
        action: "#d23e2b",
        dark: "#6d0202",
        white: "#ffffff",
        line: "#e8ddd3",
    },
    /** French law: at least 3 € shipping on print-book orders under 35 €. */
    shipping: { fee: 3, freeFrom: 35 },
} as const;

type OrderLine = { bookId: BookId; quantity: number };

export type Order = {
    number: string;
    lines: readonly OrderLine[];
    shipping: number;
};

/** Inès's order through Camille's link; Camille shares straight from the book page and buys nothing. */
export const refereeOrder: Order = {
    number: "LZ-4830217",
    lines: [{ bookId: "routeDuDiable", quantity: 1 }],
    shipping: merchant.shipping.fee,
};

export function orderTotal(order: Order): number {
    return (
        order.lines.reduce(
            (sum, line) => sum + books[line.bookId].price * line.quantity,
            0
        ) + order.shipping
    );
}
