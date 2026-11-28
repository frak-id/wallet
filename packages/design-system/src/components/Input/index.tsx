import type { RecipeVariants } from "@vanilla-extract/recipes";
import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { Box } from "../Box";
import { FieldLabel } from "../FieldLabel";
import { useFieldIds } from "../useFieldIds";
import { inputField, inputSection, inputWrapper } from "./input.css";

type InputProps = Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "width" | "height" | "color"
> & {
    /**
     * - `"default"` — standard bordered field
     * - `"bare"` — borderless 56px flat card (pair with `tone`)
     * - `"soft"` — borderless white search field with compact padding
     */
    variant?: "default" | "bare" | "soft";
    length?: "small" | "medium" | "big";
    /** `"hidden"` removes the native increment/decrement arrows of a `type="number"` field. */
    spinner?: NonNullable<RecipeVariants<typeof inputField>>["spinner"];
    /**
     * Surface tone for `variant="bare"`. Use `elevated` (default, white)
     * when the page background is not white; use `muted` (#f7f7f7) when
     * the page itself is white and the input needs contrast.
     */
    tone?: "elevated" | "muted";
    leftSection?: ReactNode;
    rightSection?: ReactNode;
    error?: boolean;
    className?: string;
    /** Class for the inner `<input>` (the wrapper takes `className`). */
    inputClassName?: string;
    /**
     * Composed field label rendered above the control, with `htmlFor`
     * internally wired to the control's `id` (generated via `useId()` when
     * no `id` prop is passed). Omit both `label` and `hint` for the
     * bare-control render.
     */
    label?: ReactNode;
    /** Hint rendered below the control, linked via `aria-describedby`. */
    hint?: ReactNode;
    ref?: Ref<HTMLInputElement>;
};

/** Single-line text field in default, bare and soft variants, with optional label, hint, error state and side slots. */
export function Input({
    variant = "default",
    length,
    spinner,
    tone,
    leftSection: leftSlot,
    rightSection: rightSlot,
    error,
    disabled,
    className,
    inputClassName,
    label,
    hint,
    id,
    "aria-describedby": ariaDescribedBy,
    ref,
    ...rest
}: InputProps) {
    const { fieldId, hintId, describedBy } = useFieldIds({
        id,
        hint,
        ariaDescribedBy,
    });

    const control = (
        <Box
            as="span"
            className={`${inputWrapper({ variant, length, tone, error, disabled })}${className ? ` ${className}` : ""}`}
        >
            {leftSlot ? (
                <Box
                    as="span"
                    className={inputSection({ variant, side: "left" })}
                >
                    {leftSlot}
                </Box>
            ) : null}
            <Box
                as="input"
                ref={ref}
                id={label ? fieldId : id}
                aria-describedby={describedBy}
                className={`${inputField({ variant, spinner })}${inputClassName ? ` ${inputClassName}` : ""}`}
                disabled={disabled}
                {...rest}
            />
            {rightSlot ? (
                <Box
                    as="span"
                    className={inputSection({ variant, side: "right" })}
                >
                    {rightSlot}
                </Box>
            ) : null}
        </Box>
    );

    if (!label && !hint) {
        return control;
    }

    return (
        <FieldLabel label={label} hint={hint} htmlFor={fieldId} hintId={hintId}>
            {control}
        </FieldLabel>
    );
}
