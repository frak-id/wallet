import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Popover, PopoverContent, PopoverTrigger } from "./index";

describe("Popover", () => {
    it("names the dialog after its trigger's text", async () => {
        render(
            <Popover open>
                <PopoverTrigger>Filters</PopoverTrigger>
                <PopoverContent>Body</PopoverContent>
            </Popover>
        );
        expect(
            await screen.findByRole("dialog", { name: "Filters" })
        ).toBeInTheDocument();
    });

    it("names the dialog after an icon trigger's aria-label", async () => {
        render(
            <Popover open>
                <PopoverTrigger asChild>
                    <button type="button" aria-label="Row actions">
                        ⋮
                    </button>
                </PopoverTrigger>
                <PopoverContent>Body</PopoverContent>
            </Popover>
        );
        expect(
            await screen.findByRole("dialog", { name: "Row actions" })
        ).toBeInTheDocument();
    });

    it("prefers the caller's aria-label", async () => {
        render(
            <Popover open>
                <PopoverTrigger>Filters</PopoverTrigger>
                <PopoverContent aria-label="Filter members">
                    Body
                </PopoverContent>
            </Popover>
        );
        const dialog = await screen.findByRole("dialog", {
            name: "Filter members",
        });
        expect(dialog).not.toHaveAttribute("aria-labelledby");
    });
});
