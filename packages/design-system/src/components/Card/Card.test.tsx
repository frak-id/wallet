import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, CardDescription, CardHeader, CardTitle } from "./index";

describe("Card", () => {
    it("should render as div with children", () => {
        render(<Card>card content</Card>);
        const el = screen.getByText("card content");
        expect(el).toBeInTheDocument();
        expect(el.tagName).toBe("DIV");
    });

    it("should have className with padding=compact different from padding=none", () => {
        const { rerender } = render(<Card padding="compact">test</Card>);
        const compactClass = screen.getByText("test").className;

        rerender(<Card padding="none">test</Card>);
        const noneClass = screen.getByText("test").className;

        expect(compactClass).not.toBe(noneClass);
    });

    it("should have different className for elevated vs muted variant", () => {
        const { rerender } = render(<Card variant="elevated">test</Card>);
        const elevatedClass = screen.getByText("test").className;

        rerender(<Card variant="muted">test</Card>);
        const mutedClass = screen.getByText("test").className;

        expect(elevatedClass).not.toBe(mutedClass);
    });

    it("has its own class for the secondary and tertiary surfaces", () => {
        const { rerender } = render(<Card variant="secondary">test</Card>);
        const secondaryClass = screen.getByText("test").className;

        rerender(<Card variant="tertiary">test</Card>);

        expect(screen.getByText("test").className).not.toBe(secondaryClass);
    });

    it("adds a class for the error tone, the selected ring, the cell padding, the interactive and the pressable card", () => {
        const { rerender } = render(<Card>test</Card>);
        const defaultClass = screen.getByText("test").className;

        for (const props of [
            { tone: "error" },
            { selected: true },
            { padding: "cell" },
            { interactive: true },
            { pressable: true },
        ] as const) {
            rerender(<Card {...props}>test</Card>);
            expect(screen.getByText("test").className).not.toBe(defaultClass);
        }
    });

    it("should render children correctly", () => {
        render(
            <Card>
                <span>child 1</span>
                <span>child 2</span>
            </Card>
        );
        expect(screen.getByText("child 1")).toBeInTheDocument();
        expect(screen.getByText("child 2")).toBeInTheDocument();
    });
});

describe("CardTitle", () => {
    it("renders as an h3 with provided text", () => {
        render(<CardTitle>Wallet</CardTitle>);
        const heading = screen.getByRole("heading", {
            name: "Wallet",
            level: 3,
        });
        expect(heading).toBeInTheDocument();
    });

    it("forwards className", () => {
        render(<CardTitle className="custom-title">Wallet</CardTitle>);
        const heading = screen.getByRole("heading", { name: "Wallet" });
        expect(heading.className).toContain("custom-title");
    });
});

describe("CardHeader", () => {
    it("renders children with title and description", () => {
        render(
            <Card>
                <CardHeader>
                    <CardTitle>Wallet</CardTitle>
                    <CardDescription>Your account address</CardDescription>
                </CardHeader>
                <span>body</span>
            </Card>
        );

        expect(
            screen.getByRole("heading", { name: "Wallet" })
        ).toBeInTheDocument();
        expect(screen.getByText("Your account address")).toBeInTheDocument();
        expect(screen.getByText("body")).toBeInTheDocument();
    });

    it("forwards className on the header", () => {
        render(
            <CardHeader className="custom-header">
                <CardTitle>X</CardTitle>
            </CardHeader>
        );
        const heading = screen.getByRole("heading", { name: "X" });
        const header = heading.parentElement;
        expect(header?.className).toContain("custom-header");
    });
});
