import type { SharingT } from "@frak-labs/wallet-shared/sharing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import i18next from "i18next";
import type { ReactNode } from "react";
import { initReactI18next } from "react-i18next";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SharingSearch } from "@/module/sharing/params/table";
import { SharingView } from "./SharingView";

const resolvedConfig = vi.fn();
const resolvedConfigArgs = vi.fn();
vi.mock("@/module/common/hook/useMerchantResolvedConfig", () => ({
    useMerchantResolvedConfig: (args: unknown) => {
        resolvedConfigArgs(args);
        return { data: resolvedConfig() };
    },
}));

vi.mock("@/module/sharing/params/fragment", () => ({
    useActivationParams: () => ({}),
}));

vi.mock("@/module/sharing/host/useHostBridge", () => ({
    useHostBridge: () => ({ returnToHost: () => false, canHandOff: false }),
}));

vi.mock("@/module/sharing/useSharingIdentity", () => ({
    useSharingIdentity: () => "550e8400-e29b-41d4-a716-446655440001",
}));

// The page itself is not under test; capture the resolved copy it is handed.
let lastTitle: string | undefined;
let lastT: SharingT | undefined;
let lastRewardQuery: { rewardKind?: string } | undefined;
let lastInstallUrl: string | null | undefined;
vi.mock("@frak-labs/wallet-shared/sharing", async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import("@frak-labs/wallet-shared/sharing")
        >();
    return {
        ...actual,
        SharingPage: () => null,
        useSharingPageController: (
            input: Parameters<typeof actual.useSharingPageController>[0]
        ) => {
            lastT = input.t;
            lastRewardQuery = input.rewardQuery;
            lastInstallUrl = input.installUrl;
            lastTitle = input.t("sharing.title");
            return actual.useSharingPageController(input);
        },
    };
});

const merchantId = "550e8400-e29b-41d4-a716-446655440000";

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}

const search = { merchantId } as SharingSearch;
const navigation = { toInstall: vi.fn(), toWallet: vi.fn() };

function renderView(overrides: Partial<SharingSearch> = {}) {
    return render(
        <SharingView
            search={{ ...search, ...overrides }}
            navigation={navigation}
        />,
        { wrapper }
    );
}

beforeAll(async () => {
    await i18next.use(initReactI18next).init({
        lng: "en",
        defaultNS: "translation",
        ns: ["translation", "customized", "common"],
        fallbackNS: ["customized", "common"],
        // As the standalone entry sets it: a lazily fetched locale lands as `added`, and
        // without this nothing re-renders when it does.
        react: { bindI18nStore: "added" },
        // `customized` is seeded because the standalone entry has it too: a merchant's
        // overrides target that namespace, and a fix that writes into it is only observably
        // isolated when the namespace already holds something.
        resources: {
            en: {
                customized: {
                    sharing: { title: "Bundled title" },
                    sdk: {
                        sharingPage: {
                            confirmation: {
                                cta: "Collect my {{ estimatedReward }}",
                                cta_noReward: "Install the app",
                            },
                            steps: {
                                2: {
                                    title: "Earn on every purchase.",
                                    title_min_product:
                                        "Earn on selected products.",
                                },
                            },
                        },
                    },
                },
                common: { sharing: { title: "Bundled title" } },
            },
        },
    });
});

beforeEach(() => {
    lastTitle = undefined;
    lastT = undefined;
    resolvedConfig.mockReset();
    resolvedConfigArgs.mockReset();
});

describe("SharingView merchant translations", () => {
    it("uses a merchant's sharing.title override", () => {
        resolvedConfig.mockReturnValue({
            sdkConfig: { translations: { "sharing.title": "Merchant A copy" } },
        });

        renderView();

        expect(lastTitle).toBe("Merchant A copy");
    });

    it("interpolates a merchant's override", () => {
        // The only reason the override does not short-circuit straight to the stored string:
        // merchant copy carries `{{productName}}`, which the business editor offers as a token.
        resolvedConfig.mockReturnValue({
            sdkConfig: {
                translations: { "sharing.title": "Share {{productName}} now" },
            },
        });

        renderView();

        expect(lastT?.("sharing.title", { productName: "Acme" })).toBe(
            "Share Acme now"
        );
    });

    it("falls back to the bundled copy when the merchant sets none", () => {
        resolvedConfig.mockReturnValue({ sdkConfig: {} });

        renderView();

        expect(lastTitle).toBe("Bundled title");
    });

    it("does not leak one merchant's override into the next", () => {
        resolvedConfig.mockReturnValue({
            sdkConfig: { translations: { "sharing.title": "Merchant A copy" } },
        });
        renderView().unmount();
        expect(lastTitle).toBe("Merchant A copy");

        resolvedConfig.mockReturnValue({ sdkConfig: {} });
        renderView();

        expect(lastTitle).toBe("Bundled title");
    });

    it("picks up a locale fetched after the first render", async () => {
        // The standalone entry fetches English on `languageChanged`, so the bundle lands after
        // the page has already rendered. A non-overridden key must follow it.
        resolvedConfig.mockReturnValue({
            sdkConfig: { translations: { "sharing.text": "Merchant body" } },
        });
        renderView();
        expect(lastTitle).toBe("Bundled title");

        await act(async () => {
            i18next.addResourceBundle(
                "en",
                "customized",
                { sharing: { title: "Fetched title" } },
                true,
                true
            );
        });

        expect(lastTitle).toBe("Fetched title");
    });

    it("leaves the shared instance untouched", () => {
        // The override never reaches i18next, so nothing can outlive the merchant that set it.
        const before = i18next.getFixedT("en", null)("sharing.title");
        resolvedConfig.mockReturnValue({
            sdkConfig: { translations: { "sharing.title": "Merchant A copy" } },
        });
        renderView().unmount();

        expect(i18next.getFixedT("en", null)("sharing.title")).toBe(before);
    });

    it("prefers a merchant's context override", () => {
        resolvedConfig.mockReturnValue({
            sdkConfig: {
                translations: {
                    "sdk.sharingPage.confirmation.cta_noReward":
                        "Join {{productName}}",
                },
            },
        });
        renderView();

        expect(
            lastT?.("sdk.sharingPage.confirmation.cta", {
                context: "noReward",
                productName: "Acme",
            })
        ).toBe("Join Acme");
    });

    it("prefers the bundled context variant over a merchant's base override", () => {
        resolvedConfig.mockReturnValue({
            sdkConfig: {
                translations: {
                    "sdk.sharingPage.confirmation.cta":
                        "Grab my {{estimatedReward}}",
                    "sdk.sharingPage.steps.2.title": "Merchant step",
                },
            },
        });
        renderView();

        expect(
            lastT?.("sdk.sharingPage.confirmation.cta", {
                context: "noReward",
                estimatedReward: "",
            })
        ).toBe("Install the app");
        expect(
            lastT?.("sdk.sharingPage.steps.2.title", {
                context: "min_product",
            })
        ).toBe("Earn on selected products.");
    });

    it("keeps a merchant's base override when no context variant exists", () => {
        resolvedConfig.mockReturnValue({
            sdkConfig: {
                translations: {
                    "sdk.sharingPage.confirmation.cta":
                        "Grab my {{estimatedReward}}",
                },
            },
        });
        renderView();

        expect(
            lastT?.("sdk.sharingPage.confirmation.cta", {
                context: "tiered",
                estimatedReward: "5 €",
            })
        ).toBe("Grab my 5 €");
    });

    it("words a merchant's reward placeholder as a ceiling, unless it already says up to", () => {
        resolvedConfig.mockReturnValue({
            sdkConfig: {
                translations: {
                    "sdk.sharingPage.confirmation.cta":
                        "Grab my {{estimatedReward}}",
                    "sdk.sharingPage.confirmation.title":
                        "Win up to {{estimatedReward}}",
                },
            },
        });
        renderView();
        const options = {
            estimatedReward: "30 €",
            estimatedRewardPhrase: "up to 30 €",
        };

        expect(lastT?.("sdk.sharingPage.confirmation.cta", options)).toBe(
            "Grab my up to 30 €"
        );
        expect(lastT?.("sdk.sharingPage.confirmation.title", options)).toBe(
            "Win up to 30 €"
        );
    });

    it("resolves the merchant config in the page's language", () => {
        // The backend flattens the tiered overrides to one language; without the page's
        // own, a French device would render the merchant's `en` copy.
        resolvedConfig.mockReturnValue(null);
        renderView();

        expect(resolvedConfigArgs).toHaveBeenCalledWith(
            expect.objectContaining({ merchantId, lang: "en" })
        );
    });
});

describe("SharingView reward kind", () => {
    it("ranks the reward by the kind the host passed", () => {
        resolvedConfig.mockReturnValue(null);
        renderView({ rewardKind: "subscription" });

        expect(lastRewardQuery).toEqual({ rewardKind: "subscription" });
    });

    it("hands the kind on to the install page", () => {
        resolvedConfig.mockReturnValue(null);
        renderView({ rewardKind: "purchase" });

        expect(lastInstallUrl).toContain("rewardKind=purchase");
    });

    it("leaves the install link alone without a kind", () => {
        resolvedConfig.mockReturnValue(null);
        renderView();

        expect(lastInstallUrl).not.toContain("rewardKind");
    });
});
