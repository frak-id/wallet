import { useTranslation } from "react-i18next";
import { Input, type InputProps } from "@/module/forms/Input";

/**
 * Six-digit one-time code field (email OTP, TOTP). Any `Input` prop passed
 * in (label, hint, error, autoFocus…) overrides the defaults.
 */
export function OtpCodeInput(props: InputProps) {
    const { t } = useTranslation();

    return (
        <Input
            variant="bare"
            tone="muted"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            label={t("auth.twoFactor.codePlaceholder")}
            {...props}
        />
    );
}
