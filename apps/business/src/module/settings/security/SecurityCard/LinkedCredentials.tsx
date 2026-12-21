import { AlertMessage } from "@frak-labs/design-system/components/AlertMessage";
import { Badge } from "@frak-labs/design-system/components/Badge";
import { Button } from "@frak-labs/design-system/components/Button";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Notice } from "@frak-labs/design-system/components/Notice";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { ExclamationTriangleIcon } from "@frak-labs/design-system/icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { VerifyEmail } from "@/module/auth/component/VerifyEmail";
import {
    linkWalletErrorMessage,
    useLinkWallet,
} from "@/module/auth/hooks/useLinkWallet";
import { authErrorMessage } from "@/module/auth/utils/authError";
import { DetailRow } from "@/module/common/component/DetailRow";
import { WalletAddress } from "@/module/common/component/HashDisplay";
import { Input } from "@/module/forms/Input";
import { OtpCodeInput } from "@/module/forms/OtpCodeInput";
import {
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
    PasswordInput,
} from "@/module/forms/PasswordInput";
import {
    useAccountCredentials,
    useLinkPassword,
    useRequestPasswordLinkCode,
} from "@/module/settings/security/useSecuritySettings";

/**
 * Linked credentials overview (§5 deliverable 5): wallet / password /
 * Shopify. Only surfaces "add" actions for what's actually missing — the
 * account model only tells the client about its own `wallet`/`authMethod`,
 * not the full credential list, so a password-linked account that also
 * signed in via Shopify has no way to distinguish "has Shopify" from
 * "authenticated via Shopify this session" without a dedicated endpoint;
 * this keeps to what `authStore` actually knows.
 */
export function LinkedCredentials() {
    const { t } = useTranslation();
    const { data: account } = useAccountCredentials();
    const {
        mutate: linkWallet,
        isPending: isLinkingWallet,
        error: linkWalletError,
    } = useLinkWallet();
    const linkWalletErrorText = linkWalletErrorMessage(linkWalletError, t);
    const [addingPassword, setAddingPassword] = useState(false);

    const wallet = account?.wallet ?? null;
    const hasPassword = !!account?.hasPassword;
    // Not tied to the password: a Shopify SSO email starts unverified too, and
    // an unverified email cannot be added to a merchant team.
    const email = account?.email ?? null;
    const emailPending = !!email && !account?.emailVerified;

    return (
        <Stack space="s">
            {/* Surfaced as an urgent banner rather than the plain hint text it
                replaces — an unverified email is the account's only recovery
                path, so it warrants more weight than the row-level badge. */}
            {emailPending && (
                <AlertMessage
                    tone="warning"
                    icon={<ExclamationTriangleIcon width={24} height={24} />}
                    title={t(
                        "settings.security.credentials.verifyBanner.title"
                    )}
                    description={t(
                        hasPassword
                            ? "settings.security.credentials.verifyBanner.description"
                            : "settings.security.credentials.verifyBanner.descriptionTeam",
                        { email }
                    )}
                />
            )}

            <DetailRow label={t("settings.security.credentials.wallet")}>
                {wallet ? (
                    <WalletAddress
                        wallet={wallet}
                        copiedText={t("common.copied")}
                    />
                ) : (
                    <Button
                        size="small"
                        variant="ghost"
                        width="auto"
                        loading={isLinkingWallet}
                        disabled={isLinkingWallet}
                        onClick={() => linkWallet()}
                    >
                        {t("settings.security.credentials.linkWallet")}
                    </Button>
                )}
            </DetailRow>
            {!wallet && (
                <Text variant="caption" color="tertiary">
                    {t("settings.security.credentials.linkWalletHint")}
                </Text>
            )}
            {linkWalletErrorText && (
                <Notice tone="error" role="alert">
                    {linkWalletErrorText}
                </Notice>
            )}

            <DetailRow label={t("settings.security.credentials.password")}>
                {hasPassword ? (
                    <Inline space="xs" alignY="center">
                        {account?.email && (
                            <Text variant="bodySmall" color="secondary">
                                {account.email}
                            </Text>
                        )}
                        <Badge variant={emailPending ? "warning" : "success"}>
                            {t(
                                emailPending
                                    ? "settings.security.credentials.pending"
                                    : "settings.security.credentials.connected"
                            )}
                        </Badge>
                    </Inline>
                ) : (
                    <Button
                        size="small"
                        variant="ghost"
                        width="auto"
                        onClick={() => setAddingPassword((open) => !open)}
                    >
                        {t("settings.security.credentials.addPasswordCta")}
                    </Button>
                )}
            </DetailRow>

            {!hasPassword && addingPassword && <AddPasswordForm />}

            {/* Email attached but unverified (password or Shopify SSO) — always
                surface the verify form (explicit send → enter code), no toggle.
                Disappears once the account query refetches as verified. */}
            {emailPending && <VerifyEmail embedded />}
        </Stack>
    );
}

/** Typed conflict codes for `POST /auth/link/password` → translated keys. */
const ADD_PASSWORD_CODE_KEYS = {
    EMAIL_TAKEN: "settings.security.credentials.emailTaken",
    PASSWORD_EXISTS: "settings.security.credentials.passwordExists",
    EMAIL_MISMATCH: "settings.security.credentials.emailMismatch",
} as const;

type AddPasswordStep =
    | { kind: "details" }
    | { kind: "code"; sentTo: string; resent: boolean };

/**
 * Email + password, then (unless the account already verified that address)
 * the code mailed to it: an email is only linked once its owner proved it.
 */
function AddPasswordForm() {
    const { t } = useTranslation();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [step, setStep] = useState<AddPasswordStep>({ kind: "details" });
    const {
        mutate: requestCode,
        isPending: isRequesting,
        error: requestError,
        reset: resetRequest,
    } = useRequestPasswordLinkCode();
    const {
        mutate: linkPassword,
        isPending: isLinking,
        error: linkError,
        isSuccess,
        reset: resetLink,
    } = useLinkPassword();

    // Map the typed conflict codes to translated messages; fall back to the
    // backend message for anything else (§2.1).
    const error = linkError ?? requestError;
    const errorMessage = error
        ? authErrorMessage(error, t, error.message, ADD_PASSWORD_CODE_KEYS)
        : null;

    // On success the account query is invalidated → the row flips to the
    // connected state. Nothing to show here anymore.
    if (isSuccess) return null;

    const trimmedEmail = email.trim();
    const submitDetails = () =>
        requestCode(trimmedEmail, {
            onSuccess: ({ codeRequired }) => {
                if (codeRequired) {
                    setStep({
                        kind: "code",
                        sentTo: trimmedEmail,
                        resent: false,
                    });
                    return;
                }
                linkPassword({ email: trimmedEmail, password });
            },
        });

    if (step.kind === "code") {
        const { sentTo, resent } = step;
        return (
            <Stack space="xs">
                <Text variant="bodySmall" color="secondary">
                    {t("settings.security.credentials.codeSent", {
                        email: sentTo,
                    })}
                </Text>
                <OtpCodeInput
                    autoFocus
                    hint={errorMessage ?? undefined}
                    error={Boolean(errorMessage)}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                />
                <Inline space="xs" alignY="center">
                    <Button
                        size="small"
                        variant="secondary"
                        width="auto"
                        loading={isLinking}
                        disabled={code.trim().length < 6 || isLinking}
                        onClick={() =>
                            linkPassword({
                                email: sentTo,
                                password,
                                code: code.trim(),
                            })
                        }
                    >
                        {t("settings.security.credentials.savePassword")}
                    </Button>
                    <Button
                        size="small"
                        variant="ghost"
                        width="auto"
                        loading={isRequesting}
                        disabled={isRequesting || isLinking}
                        onClick={() => {
                            resetLink();
                            setStep({ kind: "code", sentTo, resent: false });
                            requestCode(sentTo, {
                                onSuccess: () => {
                                    setCode("");
                                    setStep({
                                        kind: "code",
                                        sentTo,
                                        resent: true,
                                    });
                                },
                            });
                        }}
                    >
                        {t("auth.verifyEmail.resend")}
                    </Button>
                    <Button
                        size="small"
                        variant="ghost"
                        width="auto"
                        disabled={isLinking}
                        onClick={() => {
                            setCode("");
                            resetLink();
                            resetRequest();
                            setStep({ kind: "details" });
                        }}
                    >
                        {t("settings.security.credentials.changeEmail")}
                    </Button>
                </Inline>
                {resent && !errorMessage && (
                    <Notice tone="success" role="status">
                        {t("auth.verifyEmail.resent")}
                    </Notice>
                )}
            </Stack>
        );
    }

    return (
        <Stack space="xs">
            <Text variant="bodySmall" color="secondary">
                {t("settings.security.credentials.addPassword")}
            </Text>
            <Input
                variant="bare"
                tone="muted"
                type="email"
                autoComplete="email"
                label={t("auth.login.email.emailPlaceholder")}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
            />
            <PasswordInput
                variant="bare"
                tone="muted"
                autoComplete="new-password"
                label={t("auth.login.email.newPasswordPlaceholder")}
                hint={errorMessage ?? t("auth.login.email.passwordHint")}
                error={Boolean(errorMessage)}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
            />
            <Button
                size="small"
                variant="secondary"
                width="auto"
                loading={isRequesting || isLinking}
                disabled={
                    !trimmedEmail ||
                    password.length < MIN_PASSWORD_LENGTH ||
                    password.length > MAX_PASSWORD_LENGTH ||
                    isRequesting ||
                    isLinking
                }
                onClick={submitDetails}
            >
                {t("settings.security.credentials.continue")}
            </Button>
        </Stack>
    );
}
