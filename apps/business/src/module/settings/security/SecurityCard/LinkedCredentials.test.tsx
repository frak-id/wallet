import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options?.email ? `${key}:${options.email}` : key,
    }),
}));

const mockRequestCode = vi.fn();
const mockLinkPassword = vi.fn();
const NO_EMAIL_ACCOUNT = {
    email: null as string | null,
    emailVerified: false,
    hasPassword: false,
    wallet: null,
    hasShopify: false,
};
const state = {
    account: NO_EMAIL_ACCOUNT,
    requestError: null as Error | null,
    linkError: null as Error | null,
};
vi.mock("@/module/settings/security/useSecuritySettings", () => ({
    useAccountCredentials: () => ({ data: state.account }),
    useRequestPasswordLinkCode: () => ({
        mutate: mockRequestCode,
        isPending: false,
        error: state.requestError,
    }),
    useLinkPassword: () => ({
        mutate: mockLinkPassword,
        isPending: false,
        error: state.linkError,
        isSuccess: false,
        reset: vi.fn(),
    }),
}));

vi.mock("@/module/auth/hooks/useLinkWallet", () => ({
    useLinkWallet: () => ({ mutate: vi.fn(), isPending: false, error: null }),
    linkWalletErrorMessage: () => null,
}));

vi.mock("@/module/auth/component/VerifyEmail", () => ({
    VerifyEmail: () => <div>verify-email-form</div>,
}));

import { AuthError } from "@/module/auth/utils/authError";
import { LinkedCredentials } from "./LinkedCredentials";

function submitDetails(codeRequired: boolean, password = "brand-new-password") {
    mockRequestCode.mockImplementation(
        (
            _email: string,
            callbacks: { onSuccess: (data: { codeRequired: boolean }) => void }
        ) => callbacks.onSuccess({ codeRequired })
    );

    render(<LinkedCredentials />);
    fireEvent.click(
        screen.getByText("settings.security.credentials.addPasswordCta")
    );
    fireEvent.change(
        screen.getByLabelText("auth.login.email.emailPlaceholder"),
        { target: { value: " me@acme.com " } }
    );
    fireEvent.change(
        screen.getByLabelText("auth.login.email.newPasswordPlaceholder"),
        { target: { value: password } }
    );
    fireEvent.click(screen.getByText("settings.security.credentials.continue"));
}

describe("LinkedCredentials add-password form", () => {
    afterEach(() => {
        vi.clearAllMocks();
        state.account = NO_EMAIL_ACCOUNT;
        state.requestError = null;
        state.linkError = null;
    });

    test("asks for the mailed code before linking a new email", () => {
        submitDetails(true);

        expect(mockRequestCode).toHaveBeenCalledWith(
            "me@acme.com",
            expect.anything()
        );
        expect(mockLinkPassword).not.toHaveBeenCalled();
        expect(
            screen.getByText(
                "settings.security.credentials.codeSent:me@acme.com"
            )
        ).toBeInTheDocument();

        fireEvent.change(
            screen.getByLabelText("auth.twoFactor.codePlaceholder"),
            {
                target: { value: "123456" },
            }
        );
        fireEvent.click(
            screen.getByText("settings.security.credentials.savePassword")
        );

        expect(mockLinkPassword).toHaveBeenCalledWith({
            email: "me@acme.com",
            password: "brand-new-password",
            code: "123456",
        });
    });

    test("links straight away when the account already verified the email", () => {
        submitDetails(false);

        expect(mockLinkPassword).toHaveBeenCalledWith({
            email: "me@acme.com",
            password: "brand-new-password",
        });
    });

    test("keeps Continue disabled past the backend maximum password length", () => {
        submitDetails(true, "x".repeat(129));

        expect(mockRequestCode).not.toHaveBeenCalled();
    });

    test("translates a wrong code and a throttled resend in the code step", () => {
        submitDetails(true);
        state.linkError = new AuthError(
            "Invalid or expired code",
            "INVALID_CODE"
        );
        fireEvent.change(
            screen.getByLabelText("auth.twoFactor.codePlaceholder"),
            {
                target: { value: "000000" },
            }
        );
        expect(screen.getByText("errors.auth.invalidCode")).toBeInTheDocument();

        state.linkError = null;
        state.requestError = new AuthError("Retry in 42s", "OTP_THROTTLED");
        fireEvent.change(
            screen.getByLabelText("auth.twoFactor.codePlaceholder"),
            {
                target: { value: "111111" },
            }
        );
        expect(
            screen.getByText("errors.auth.otpThrottled")
        ).toBeInTheDocument();
    });
});

describe("LinkedCredentials email verification", () => {
    afterEach(() => {
        state.account = NO_EMAIL_ACCOUNT;
    });

    test("offers to verify a Shopify SSO email even without a password", () => {
        state.account = {
            ...NO_EMAIL_ACCOUNT,
            email: "staff@shop.com",
            hasShopify: true,
        };

        render(<LinkedCredentials />);

        expect(screen.getByText("verify-email-form")).toBeInTheDocument();
    });

    test("names the unverified email with the recovery reason for a password account", () => {
        state.account = {
            ...NO_EMAIL_ACCOUNT,
            email: "owner@shop.com",
            hasPassword: true,
        };

        render(<LinkedCredentials />);

        expect(
            screen.getByText(
                "settings.security.credentials.verifyBanner.description:owner@shop.com"
            )
        ).toBeInTheDocument();
    });

    test("names the unverified email with the team reason for a Shopify account", () => {
        state.account = {
            ...NO_EMAIL_ACCOUNT,
            email: "staff@shop.com",
            hasShopify: true,
        };

        render(<LinkedCredentials />);

        expect(
            screen.getByText(
                "settings.security.credentials.verifyBanner.descriptionTeam:staff@shop.com"
            )
        ).toBeInTheDocument();
    });

    test("shows no verification form once the email is verified", () => {
        state.account = {
            ...NO_EMAIL_ACCOUNT,
            email: "staff@shop.com",
            emailVerified: true,
            hasShopify: true,
        };

        render(<LinkedCredentials />);

        expect(screen.queryByText("verify-email-form")).toBeNull();
    });
});
