import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { isExplorerListed, listedOnExplorerSql } from "./explorerListing";

const NOW = new Date("2026-12-17T00:00:00.000Z");

describe("isExplorerListed", () => {
    it.each([
        ["enabled and not hidden", NOW, null, true],
        ["never enabled", null, null, false],
        ["hidden by an admin", NOW, NOW, false],
        ["hidden without being enabled", null, NOW, false],
    ])("%s", (_case, explorerEnabledAt, explorerHiddenAt, listed) => {
        expect(isExplorerListed({ explorerEnabledAt, explorerHiddenAt })).toBe(
            listed
        );
    });
});

describe("listedOnExplorerSql", () => {
    it("requires the explorer to be enabled and not hidden", () => {
        const condition = listedOnExplorerSql();
        if (!condition) throw new Error("expected a condition");

        const { sql } = new PgDialect().sqlToQuery(condition);

        expect(sql).toContain('"explorer_enabled_at" is not null');
        expect(sql).toContain('"explorer_hidden_at" is null');
    });
});
