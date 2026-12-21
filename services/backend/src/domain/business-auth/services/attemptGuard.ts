import { EMAIL_OTP } from "./EmailOtpService";

/**
 * Per-account failed-attempt lockout for 2FA verification (TOTP + recovery
 * codes, plan §1.8 / M3): the IP-keyed rate limiter is bypassable, so this
 * gate is keyed on the identity. Shares the email-OTP ceiling so both
 * channels lock after the same number of attempts.
 */
export const TWO_FACTOR_LOCKOUT = {
    MAX_ATTEMPTS: EMAIL_OTP.MAX_VERIFY_ATTEMPTS,
    /** Rolling lockout window; matches the email-OTP send window. */
    WINDOW_MS: EMAIL_OTP.SEND_WINDOW_MS,
} as const;
