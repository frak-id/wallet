import { translation } from "@frak-labs/wallet-shared/i18n/locales/en";
import type { TFunction } from "i18next";

type Options = Record<string, string | number | undefined>;

function lookup(key: string): string | undefined {
    const found = key
        .split(".")
        .reduce<unknown>(
            (node, part) =>
                typeof node === "object" && node !== null
                    ? (node as Record<string, unknown>)[part]
                    : undefined,
            translation
        );
    return typeof found === "string" ? found : undefined;
}

/** English `t` over the real locale file, with `{{x}}` interpolation and `_one` / `_other` plurals. */
export const enTranslate = ((key: string, options: Options = {}) => {
    const plural =
        typeof options.count === "number"
            ? lookup(`${key}_${options.count === 1 ? "one" : "other"}`)
            : undefined;
    const template = plural ?? lookup(key) ?? key;
    return template.replace(/{{(\w+)}}/g, (_, name: string) =>
        String(options[name] ?? "")
    );
}) as unknown as TFunction;
