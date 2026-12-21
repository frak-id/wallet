import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MerchantData } from "@/module/merchant/queries/queryOptions";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string) => key,
        i18n: { language: "en" },
    }),
    Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
}));

vi.mock("@frak-labs/ui-preview", () => ({
    ExplorerPhonePreview: () => null,
    previewWrap: "previewWrap",
}));

vi.mock("@/module/common/component/FloatingPhonePreview", () => ({
    FloatingPhonePreview: ({ children }: { children: ReactNode }) => (
        <div>{children}</div>
    ),
}));

vi.mock("@/module/merchant/component/ImageUploadField", () => ({
    ImageUploadField: () => null,
}));

vi.mock("@/module/merchant/component/MultiHeroImagesField", () => ({
    MultiHeroImagesField: () => null,
}));

vi.mock("@/module/merchant/component/saveRegistry", () => ({
    useCustomizeSection: vi.fn(),
}));

vi.mock("@/module/merchant/hook/useMerchantUpdate", () => ({
    useMerchantUpdate: () => ({ mutateAsync: vi.fn(), isSuccess: false }),
}));

let merchant: MerchantData;
vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({ data: merchant }),
}));

import { ExplorerSettings } from "./ExplorerSettings";
import { ExplorerSummary } from "./ExplorerSummary";

const listed: MerchantData = {
    id: "m1",
    domain: "shop.example.com",
    name: "Shop",
    ownerWallet: null,
    bankAddress: null,
    defaultRewardToken: "0xFdEed5cE7E281B4e0F163B70eBe2Cf0B10803b7B",
    explorerConfig: { description: "Handmade gifts" },
    explorerEnabledAt: "2026-02-01T09:00:00.000Z",
    explorerHiddenAt: null,
    verifiedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    role: "owner",
    allowedDomains: [],
    allowedPackageIds: [],
};

const hiddenNotice = "merchantEdit.explorer.hiddenByFrak";

describe("ExplorerSettings", () => {
    beforeEach(() => {
        merchant = listed;
    });

    it("shows no hidden notice while Frak has not hidden the merchant", () => {
        render(<ExplorerSettings merchantId="m1" />);

        expect(screen.queryByText(hiddenNotice)).not.toBeInTheDocument();
    });

    it("shows the hidden notice once explorerHiddenAt is set", () => {
        merchant = { ...listed, explorerHiddenAt: "2026-03-12T10:30:00.000Z" };
        render(<ExplorerSettings merchantId="m1" />);

        expect(screen.getByRole("status")).toHaveTextContent(hiddenNotice);
    });
});

describe("ExplorerSummary", () => {
    it("reads Listed for a listed merchant and Hidden by Frak, without the merchant notice, once hidden", () => {
        merchant = listed;
        const { rerender } = render(<ExplorerSummary merchantId="m1" />);
        expect(
            screen.getByText("merchantEdit.explorer.readOnly.listed")
        ).toBeInTheDocument();

        merchant = { ...listed, explorerHiddenAt: "2026-03-12T10:30:00.000Z" };
        rerender(<ExplorerSummary merchantId="m1" />);
        expect(
            screen.getByText("merchantEdit.explorer.readOnly.hidden")
        ).toBeInTheDocument();
        expect(
            screen.queryByText("merchantEdit.explorer.readOnly.listed")
        ).not.toBeInTheDocument();
        expect(screen.queryByText(hiddenNotice)).not.toBeInTheDocument();
    });
});
