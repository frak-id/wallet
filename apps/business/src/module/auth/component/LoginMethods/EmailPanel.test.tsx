import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, vi } from "vitest";
import { toAuthError } from "@/module/auth/utils/authError";
import { describe, expect, test } from "@/tests/vitest-fixtures";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => vi.fn(),
}));

const { mockLogin, mockRegister } = vi.hoisted(() => ({
    mockLogin: vi.fn(),
    mockRegister: vi.fn(),
}));
const idle = { mutate: vi.fn(), isPending: false, error: null };
vi.mock("@/module/auth/hooks/useEmailAuth", () => ({
    usePasswordLogin: () => mockLogin(),
    useRegisterAccount: () => mockRegister(),
    useRequestPasswordReset: () => idle,
    useConfirmPasswordReset: () => idle,
}));

import { EmailPanel } from "./EmailPanel";

type Callbacks = { onSuccess?: () => void; onError?: (e: unknown) => void };

function useFailingLogin(status: number) {
    const [error, setError] = useState<unknown>(null);
    return {
        isPending: false,
        error,
        mutate: (_: unknown, callbacks: Callbacks) => {
            const failure = toAuthError({ status, value: "Backend text" }, "x");
            setError(failure);
            callbacks.onError?.(failure);
        },
    };
}

describe("EmailPanel register then automatic login", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    function registerWithLoginFailing(status: number) {
        mockRegister.mockReturnValue({
            ...idle,
            mutate: (_: unknown, callbacks: Callbacks) =>
                callbacks.onSuccess?.(),
        });
        mockLogin.mockImplementation(() => useFailingLogin(status));
        render(<EmailPanel />);
        fireEvent.click(screen.getByText("auth.login.email.registerCta"));
        fireEvent.change(
            screen.getByLabelText("auth.login.email.emailPlaceholder"),
            {
                target: { value: "marchand@example.com" },
            }
        );
        fireEvent.change(
            screen.getByLabelText("auth.login.email.createPasswordPlaceholder"),
            { target: { value: "un-mot-de-passe-long" } }
        );
        fireEvent.click(screen.getByText("auth.login.email.registerSubmit"));
    }

    test.each([503, 429])(
        "a login failing with %i keeps the register form with the outage hint",
        (status) => {
            registerWithLoginFailing(status);

            expect(
                screen.getByText("errors.auth.unavailable")
            ).toBeInTheDocument();
            expect(
                screen.queryByText("auth.login.email.existingAccountHint")
            ).not.toBeInTheDocument();
        }
    );

    test("a refused login goes back to the login form with the existing-account hint", () => {
        registerWithLoginFailing(401);

        expect(
            screen.getByText("auth.login.email.existingAccountHint")
        ).toBeInTheDocument();
    });
});

describe("EmailPanel login errors", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    test.each([
        [401, "auth.login.email.loginError"],
        [503, "errors.auth.unavailable"],
        [500, "errors.auth.unavailable"],
        [429, "errors.auth.unavailable"],
    ])("a login failing with %i shows %s", (status, message) => {
        mockRegister.mockReturnValue(idle);
        mockLogin.mockReturnValue({
            ...idle,
            error: toAuthError({ status, value: "Backend text" }, "x"),
        });

        render(<EmailPanel />);

        expect(screen.getByText(message)).toBeInTheDocument();
    });
});
