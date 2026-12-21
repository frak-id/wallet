import { describe, expect, it } from "vitest";
import { emailMatchFormula } from "./utils";

const PREFIX = "LOWER({Email}) = '";

/** Reads the formula's string literal the way Airtable does; `rest` is what follows its closing quote. */
function readLiteral(formula: string): { value: string; rest: string } {
    expect(formula.startsWith(PREFIX)).toBe(true);
    let value = "";
    for (let i = PREFIX.length; i < formula.length; i++) {
        const char = formula[i];
        if (char === "\\") {
            i++;
            value += formula[i];
        } else if (char === "'") {
            return { value, rest: formula.slice(i + 1) };
        } else {
            value += char;
        }
    }
    throw new Error("Unterminated string literal");
}

describe("emailMatchFormula", () => {
    it("compares the lowercased email against the lowercased field", () => {
        expect(emailMatchFormula("John.Doe@Example.com")).toBe(
            "LOWER({Email}) = 'john.doe@example.com'"
        );
    });

    it.each([
        "a\\' OR TRUE() OR \\'",
        'a\\\'+OR+FIND("a",{Email})',
        "a\\'=\\'a",
        "o'brien@example.com",
        "trailing\\",
        "\\\\'",
    ])("keeps %s inside a single string literal", (email) => {
        const { value, rest } = readLiteral(emailMatchFormula(email));

        expect(rest).toBe("");
        expect(value).toBe(email.toLowerCase());
    });
});
