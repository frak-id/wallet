import type {
    AffiliateBrandInfo,
    AllowedPackageId,
    MerchantDetailResponse,
} from "@frak-labs/backend-elysia/api/schemas";
import { queryOptions } from "@tanstack/react-query";
import type { Address } from "viem";
import { authenticatedBackendApi } from "@/api/backendClient";
import merchantsMockData from "@/mock/merchants.json";
import { useAuthStore } from "@/stores/authStore";
import { merchantDetailQueryKey, myMerchantsQueryKey } from "./queryKeys";

function checkDemoMode(isDemoModeParam: boolean): boolean {
    if (isDemoModeParam) return true;
    return useAuthStore.getState().token === "demo-token";
}

export type MerchantRole = "owner" | "admin" | "platform_admin" | "none";

export type MerchantData = {
    id: string;
    domain: string;
    name: string;
    // Null for walletless-owned merchants (backend Phase 2)
    ownerWallet: Address | null;
    bankAddress: Address | null;
    defaultRewardToken: Address;
    explorerConfig: {
        heroImageUrl?: string;
        heroImageUrls?: string[];
        logoUrl?: string;
        description?: string;
    } | null;
    explorerEnabledAt: string | null;
    explorerHiddenAt: string | null;
    verifiedAt: string | null;
    createdAt: string | null;
    role: MerchantRole;
    allowedDomains: string[];
    allowedPackageIds: AllowedPackageId[];
    isAffiliate?: boolean;
    affiliate?: AffiliateBrandInfo | null;
    subscriptionProvider?: MerchantDetailResponse["subscriptionProvider"];
    subscriptionStatus?: MerchantDetailResponse["subscriptionStatus"];
};

function getMerchantMockData(merchantId: string): MerchantData {
    const allMerchants = [
        ...merchantsMockData.owned,
        ...merchantsMockData.adminOf,
    ];
    const merchant = allMerchants.find((m) => m.id === merchantId);
    return (merchant ?? merchantsMockData.owned[0]) as MerchantData;
}

export const merchantQueryOptions = (merchantId: string, isDemoMode: boolean) =>
    queryOptions({
        queryKey: merchantDetailQueryKey(merchantId, isDemoMode),
        enabled: !!merchantId,
        queryFn: async (): Promise<MerchantData> => {
            const isDemo = checkDemoMode(isDemoMode);

            // Return mock data in demo mode
            if (isDemo) {
                return getMerchantMockData(merchantId);
            }

            const { data, error } = await authenticatedBackendApi
                .merchant({ merchantId })
                .get();

            if (error || !data) {
                throw new Error(
                    typeof error === "string"
                        ? error
                        : "Failed to fetch merchant"
                );
            }

            return {
                id: data.id,
                domain: data.domain,
                name: data.name,
                ownerWallet: data.ownerWallet,
                bankAddress: data.bankAddress,
                defaultRewardToken: data.defaultRewardToken,
                explorerConfig: data.explorerConfig,
                explorerEnabledAt: data.explorerEnabledAt,
                explorerHiddenAt: data.explorerHiddenAt ?? null,
                verifiedAt: data.verifiedAt,
                createdAt: data.createdAt,
                role: data.role,
                allowedDomains: data.allowedDomains ?? [],
                allowedPackageIds: data.allowedPackageIds ?? [],
                affiliate: data.affiliate ?? null,
                subscriptionProvider: data.subscriptionProvider ?? null,
                subscriptionStatus: data.subscriptionStatus ?? null,
            };
        },
        staleTime: isDemoMode ? Number.POSITIVE_INFINITY : 5 * 60 * 1000,
        initialData: isDemoMode ? getMerchantMockData(merchantId) : undefined,
    });

function getMyMerchantsMockData(): {
    owned: MerchantData[];
    adminOf: MerchantData[];
    isPlatformAdmin: boolean;
    allMerchants?: MerchantData[];
} {
    return {
        owned: merchantsMockData.owned as MerchantData[],
        adminOf: merchantsMockData.adminOf as MerchantData[],
        isPlatformAdmin: false,
    };
}

export const myMerchantsQueryOptions = (isDemoMode: boolean) =>
    queryOptions({
        queryKey: myMerchantsQueryKey(isDemoMode),
        queryFn: async () => {
            const isDemo = checkDemoMode(isDemoMode);

            // Return mock data in demo mode
            if (isDemo) {
                return getMyMerchantsMockData();
            }

            const { data, error } =
                await authenticatedBackendApi.merchant.my.get();

            if (error || !data) {
                throw new Error("Failed to fetch merchants");
            }

            return {
                owned: data.owned,
                adminOf: data.adminOf,
                isPlatformAdmin: data.isPlatformAdmin,
                allMerchants: data.allMerchants,
            };
        },
        staleTime: isDemoMode ? Number.POSITIVE_INFINITY : 2 * 60 * 1000,
        initialData: isDemoMode ? getMyMerchantsMockData() : undefined,
    });
