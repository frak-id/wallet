import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SupportLink } from "./index";

describe("SupportLink", () => {
    it("opens a mail to Frak support around the text it is given", () => {
        render(<SupportLink>Contact us</SupportLink>);

        expect(
            screen.getByRole("link", { name: "Contact us" })
        ).toHaveAttribute("href", "mailto:hello@frak-labs.com");
    });
});
