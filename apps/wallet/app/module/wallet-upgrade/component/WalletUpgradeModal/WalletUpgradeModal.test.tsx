import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { upgrade, modalProps, state } = vi.hoisted(() => ({
    upgrade: {
        mutate: vi.fn(),
        isPending: false,
        isError: false,
    },
    modalProps: vi.fn(),
    state: {
        needed: true as boolean | undefined,
        hasLocalPasskey: true,
        inFlight: 0,
    },
}));

vi.mock("@tanstack/react-query", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@tanstack/react-query")>()),
    useIsMutating: () => state.inFlight,
}));
vi.mock("@/module/wallet-upgrade/hook/useWalletUpgradeNeeded", () => ({
    useWalletUpgradeNeeded: () => ({ data: state.needed }),
}));
vi.mock("@/module/wallet-upgrade/utils/localPasskey", () => ({
    getLocalPasskey: () => (state.hasLocalPasskey ? {} : null),
}));

vi.mock("@frak-labs/design-system/components/ResponsiveModal", () => ({
    ResponsiveModal: (props: {
        children: React.ReactNode;
        dismissible?: boolean;
    }) => {
        modalProps(props);
        return <div>{props.children}</div>;
    },
}));
vi.mock("@/module/wallet-upgrade/hook/useUpgradeWallet", () => ({
    useUpgradeWallet: () => upgrade,
}));

import { WalletUpgradeModal } from "./index";

describe("WalletUpgradeModal", () => {
    beforeEach(() => {
        upgrade.mutate.mockClear();
        upgrade.isPending = false;
        upgrade.isError = false;
        state.needed = true;
        state.hasLocalPasskey = true;
        state.inFlight = 0;
    });

    it("is not dismissible", () => {
        render(<WalletUpgradeModal onClose={vi.fn()} />);

        expect(modalProps).toHaveBeenCalledWith(
            expect.objectContaining({ dismissible: false })
        );
    });

    it("runs the upgrade from the call to action and closes once it succeeds", () => {
        const onClose = vi.fn();
        upgrade.mutate.mockImplementation((_, { onSuccess }) => onSuccess());
        render(<WalletUpgradeModal onClose={onClose} />);

        fireEvent.click(screen.getByRole("button"));

        expect(upgrade.mutate).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows the error and a retry button after a failure", () => {
        upgrade.isError = true;
        render(<WalletUpgradeModal onClose={vi.fn()} />);

        expect(screen.getByText("wallet.upgrade.error")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button"));
        expect(upgrade.mutate).toHaveBeenCalledTimes(1);
    });

    it("closes once the session has no local passkey", () => {
        state.hasLocalPasskey = false;
        const onClose = vi.fn();
        render(<WalletUpgradeModal onClose={onClose} />);

        expect(onClose).toHaveBeenCalled();
    });

    it("closes once the wallet no longer needs the upgrade", () => {
        state.needed = false;
        const onClose = vi.fn();
        render(<WalletUpgradeModal onClose={onClose} />);

        expect(onClose).toHaveBeenCalled();
    });

    it("stays open while detection is unresolved", () => {
        state.needed = undefined;
        const onClose = vi.fn();
        render(<WalletUpgradeModal onClose={onClose} />);

        expect(onClose).not.toHaveBeenCalled();
    });

    it("blocks a second submission while an upgrade is in flight", () => {
        state.inFlight = 1;
        render(<WalletUpgradeModal onClose={vi.fn()} />);

        fireEvent.click(screen.getByRole("button"));
        expect(upgrade.mutate).not.toHaveBeenCalled();
    });
});
