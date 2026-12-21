import { beforeEach, describe, expect, it, vi } from "vitest";

const { accountRepositoryMocks, dnsCheckMocks, merchantRepositoryMocks } =
    vi.hoisted(() => ({
        accountRepositoryMocks: { findById: vi.fn() },
        dnsCheckMocks: {
            getNormalizedDomain: vi.fn((domain: string) => domain),
            isValidDomain: vi.fn(),
        },
        merchantRepositoryMocks: { findByDomain: vi.fn() },
    }));

vi.mock("../../../src/domain/business-auth", () => ({
    BusinessAuthContext: {
        repositories: { account: accountRepositoryMocks },
        services: {},
    },
}));

vi.mock("../../../src/domain/merchant", () => ({
    MerchantContext: {
        repositories: {
            dnsCheck: dnsCheckMocks,
            merchant: merchantRepositoryMocks,
        },
        services: {},
    },
}));

vi.mock("../../../src/domain/affiliate", () => ({ AffiliateContext: {} }));
vi.mock("../../../src/domain/campaign-bank", () => ({
    CampaignBankContext: {},
}));

vi.mock("../../../src/api/business/middleware/session", async () => {
    const actual = await vi.importActual<
        typeof import("../../../src/api/business/middleware/session")
    >("../../../src/api/business/middleware/session");
    const { businessSessionContextMock } = await import("../../mock/common");
    return {
        businessSessionContext: businessSessionContextMock,
        StepUpRequired401: actual.StepUpRequired401,
        isPlatformAdminAuth: vi.fn(async () => false),
    };
});

import { merchantRegistrationRoutes } from "../../../src/api/business/merchant/registration";
// Shared infra mocks (rate limiter no-op, log, JwtContext, …).
import "../../mock/common";
import { JwtContextMock } from "../../mock/common";

const ACCOUNT_ID = "00000000-0000-0000-0000-00000000acc1";

function verify(setupCode?: string): Promise<Response> {
    const query = new URLSearchParams({ domain: "shop.example" });
    if (setupCode) query.set("setupCode", setupCode);
    return merchantRegistrationRoutes.handle(
        new Request(`http://localhost/register/verify?${query}`, {
            headers: { "x-business-auth": "session-token" },
        })
    );
}

describe("GET /register/verify walletless setup code", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        JwtContextMock.business.verify.mockResolvedValue({
            accountId: ACCOUNT_ID,
            wallet: null,
        } as never);
        merchantRepositoryMocks.findByDomain.mockResolvedValue(null);
        dnsCheckMocks.isValidDomain.mockResolvedValue(false);
    });

    it("binds the code to the account email once it is verified", async () => {
        accountRepositoryMocks.findById.mockResolvedValue({
            id: ACCOUNT_ID,
            email: "owner@shop.example",
            emailVerifiedAt: new Date(),
        });
        dnsCheckMocks.isValidDomain.mockResolvedValue(true);

        const response = await verify("0xabc");

        expect(await response.json()).toMatchObject({
            isDomainValid: true,
            setupCodeEmailUnverified: false,
        });
        expect(dnsCheckMocks.isValidDomain).toHaveBeenCalledWith(
            expect.objectContaining({ email: "owner@shop.example" })
        );
    });

    it("never binds the code to an unverified email and asks to confirm it", async () => {
        accountRepositoryMocks.findById.mockResolvedValue({
            id: ACCOUNT_ID,
            email: "owner@shop.example",
            emailVerifiedAt: null,
        });

        const response = await verify("0xabc");

        expect(await response.json()).toMatchObject({
            isDomainValid: false,
            setupCodeEmailUnverified: true,
        });
        expect(dnsCheckMocks.isValidDomain).toHaveBeenCalledWith(
            expect.objectContaining({ email: null })
        );
    });

    it("does not flag the email when no setup code was given", async () => {
        accountRepositoryMocks.findById.mockResolvedValue({
            id: ACCOUNT_ID,
            email: "owner@shop.example",
            emailVerifiedAt: null,
        });

        const response = await verify();

        expect(await response.json()).toMatchObject({
            isDomainValid: false,
            setupCodeEmailUnverified: false,
        });
    });
});
