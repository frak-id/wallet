import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UsdcFundingOptions } from "./index";

const config = vi.hoisted(() => ({
    prod: true,
    tauri: false,
    usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" as const,
}));

vi.mock("@frak-labs/app-essentials", () => ({
    get isRunningInProd() {
        return config.prod;
    },
    currentStablecoins: { usdc: config.usdc },
}));
vi.mock("@frak-labs/app-essentials/utils/platform", () => ({
    get IS_TAURI() {
        return config.tauri;
    },
}));
vi.mock("@frak-labs/wallet-shared", () => ({ ExternalLink: "a" }));
vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const token = {
    token: config.usdc,
    decimals: 6,
    rawBalance: "0xf4240" as const,
};

describe("USDC funding options", () => {
    beforeEach(() => {
        config.prod = true;
        config.tauri = false;
    });

    it("offers fixed external quotes one atomic unit above the balance", () => {
        render(<UsdcFundingOptions amount="1.000001" token={token} />);
        expect(
            screen
                .getAllByRole("link", { hidden: true })
                .map((link) => link.getAttribute("href"))
        ).toEqual([
            "https://www.bitpont.com/swap/arbitrum/eth/usdc/#swap-workspace",
            "https://www.bitpont.com/bridge/base/usdc/arbitrum/usdc/#bridgeTicket",
            "https://www.bitpont.com/bridge/evm-56/usdc/arbitrum/usdc/#bridgeTicket",
            "https://www.bitpont.com/bridge/optimism/usdc/arbitrum/usdc/#bridgeTicket",
        ]);
        expect(screen.getByText("wallet.tokens.fundingNotice")).toBeTruthy();
    });

    it("checks a leading decimal against the exact USDC balance", () => {
        const balance = { ...token, rawBalance: "0x7a11f" as const };
        const { container, rerender } = render(
            <UsdcFundingOptions amount=".5" token={balance} />
        );
        expect(container.querySelector("details")).toBeTruthy();
        rerender(<UsdcFundingOptions amount=".499999" token={balance} />);
        expect(container.firstChild).toBeNull();
        rerender(<UsdcFundingOptions amount=".5000001" token={balance} />);
        expect(container.firstChild).toBeNull();
    });

    it.each(["", "0", "-1", "0.999999", "1", "1.0000009", "2e3", "Infinity"])(
        "hides options for %s",
        (amount) => {
            const { container } = render(
                <UsdcFundingOptions amount={amount} token={token} />
            );
            expect(container.firstChild).toBeNull();
        }
    );

    it("keeps test builds, native apps, and other assets out", () => {
        config.prod = false;
        const { container, rerender } = render(
            <UsdcFundingOptions amount="2" token={token} />
        );
        expect(container.firstChild).toBeNull();
        config.prod = true;
        config.tauri = true;
        rerender(<UsdcFundingOptions amount="2" token={token} />);
        expect(container.firstChild).toBeNull();
        config.tauri = false;
        rerender(
            <UsdcFundingOptions
                amount="2"
                token={{
                    ...token,
                    token: "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8",
                }}
            />
        );
        expect(container.firstChild).toBeNull();
        rerender(
            <UsdcFundingOptions amount="2" token={{ ...token, decimals: 18 }} />
        );
        expect(container.firstChild).toBeNull();
    });
});
