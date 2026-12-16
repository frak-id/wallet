import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const EXTENSION = resolve(__dirname, "../extensions/theme-components");
const read = (path: string) => readFileSync(resolve(EXTENSION, path), "utf-8");

const BLOCKS_WITH_REWARD_KIND = ["referral_button", "banner"];
const RENDER =
    /{%\s*render 'frak_reward_kind',\s*product: product,\s*override: block\.settings\.reward_kind\s*%}/;

function schemaOf(block: string) {
    const source = read(`blocks/${block}.liquid`);
    const match = source.match(/{%\s*schema\s*%}([\s\S]*?){%\s*endschema\s*%}/);
    return JSON.parse(match?.[1] ?? "{}") as {
        settings: {
            id?: string;
            default?: string;
            label?: string;
            info?: string;
            options?: { value: string; label: string }[];
        }[];
    };
}

function lookup(locale: unknown, key: string): unknown {
    return key
        .replace(/^t:/, "")
        .split(".")
        .reduce<unknown>(
            (node, part) => (node as Record<string, unknown>)?.[part],
            locale
        );
}

describe("theme blocks reward kind", () => {
    it.each(BLOCKS_WITH_REWARD_KIND)(
        "%s hands the product and its setting to the snippet",
        (block) => {
            expect(read(`blocks/${block}.liquid`)).toMatch(RENDER);
        }
    );

    it.each(BLOCKS_WITH_REWARD_KIND)(
        "%s offers Auto, Subscriptions and One-time purchases, Auto first",
        (block) => {
            const setting = schemaOf(block).settings.find(
                (s) => s.id === "reward_kind"
            );
            expect(setting?.default).toBe("auto");
            expect(setting?.options?.map((o) => o.value)).toEqual([
                "auto",
                "subscription",
                "purchase",
            ]);
        }
    );
});

describe("frak_reward_kind snippet", () => {
    const snippet = read("snippets/frak_reward_kind.liquid");

    it("reads the product's selling plans, and only on a product", () => {
        expect(snippet).toContain("if product");
        expect(snippet).toContain("product.requires_selling_plan");
        expect(snippet).toContain("product.selling_plan_groups.size == 0");
    });

    it("maps a plan-only product to subscription and a plan-less one to purchase", () => {
        const requiresPlan = snippet.indexOf("product.requires_selling_plan");
        const noGroups = snippet.indexOf("product.selling_plan_groups.size");
        expect(snippet.indexOf("'subscription'", requiresPlan)).toBeLessThan(
            noGroups
        );
        expect(snippet.indexOf("'purchase'", noGroups)).toBeGreaterThan(
            noGroups
        );
    });

    it("prints only the two literal attributes, never a variable", () => {
        const echoes = [...snippet.matchAll(/echo (.+)/g)].map((m) => m[1]);
        expect(echoes).toEqual([
            `'reward-kind="subscription"'`,
            `'reward-kind="purchase"'`,
        ]);
        expect(snippet).not.toContain("{{");
    });
});

describe("theme extension schema locales", () => {
    const en = JSON.parse(read("locales/en.default.schema.json"));
    const fr = JSON.parse(read("locales/fr.schema.json"));

    it.each(BLOCKS_WITH_REWARD_KIND)(
        "%s labels resolve in English and French",
        (block) => {
            const setting = schemaOf(block).settings.find(
                (s) => s.id === "reward_kind"
            );
            const keys = [
                setting?.label,
                setting?.info,
                ...(setting?.options?.map((o) => o.label) ?? []),
            ];
            for (const key of keys) {
                expect(key).toMatch(/^t:/);
                expect(typeof lookup(en, key as string)).toBe("string");
                expect(typeof lookup(fr, key as string)).toBe("string");
            }
        }
    );

    it("carries the same keys in both languages", () => {
        const keysOf = (node: unknown, prefix = ""): string[] =>
            Object.entries(node as Record<string, unknown>).flatMap(
                ([key, value]) =>
                    typeof value === "object" && value !== null
                        ? keysOf(value, `${prefix}${key}.`)
                        : [`${prefix}${key}`]
            );
        expect(keysOf(fr).sort()).toEqual(keysOf(en).sort());
    });
});
