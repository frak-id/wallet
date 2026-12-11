import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { upgrade, modalProps } = vi.hoisted(() => ({
    upgrade: {
        mutate: vi.fn(),
        isPending: false,
        isError: false,
    },
    modalProps: vi.fn(),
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
});
