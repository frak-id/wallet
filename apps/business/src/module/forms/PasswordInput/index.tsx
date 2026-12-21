import { EyeIcon, EyeOffIcon } from "@frak-labs/design-system/icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, type InputProps } from "@/module/forms/Input";
import * as styles from "./password-input.css";

/**
 * Client-side mirror of the backend password policy
 * (`PasswordService.MIN_LENGTH` / `MAX_LENGTH`) — keep them in sync.
 */
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Password field with a show/hide reveal toggle rendered in the DS Input's
 * `rightSection`. Forwards every other `Input` prop (label, hint, error,
 * autoComplete…) untouched.
 */
export function PasswordInput({
    type: _type,
    rightSection: _rightSection,
    ...props
}: InputProps) {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(false);

    return (
        <Input
            {...props}
            type={visible ? "text" : "password"}
            rightSection={
                <button
                    type="button"
                    className={styles.toggle}
                    onClick={() => setVisible((prev) => !prev)}
                    aria-label={t(
                        visible ? "common.hidePassword" : "common.showPassword"
                    )}
                >
                    {visible ? (
                        <EyeOffIcon width={18} height={18} />
                    ) : (
                        <EyeIcon width={18} height={18} />
                    )}
                </button>
            }
        />
    );
}
