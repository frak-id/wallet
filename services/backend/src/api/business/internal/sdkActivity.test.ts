import { beforeEach, describe, expect, it, vi } from "vitest";

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000001";
const WALLET = "0x00000000000000000000000000000000000000ad";

type MerchantRow = {
    id: string;
    domain: string;
    explorerConfig: { heroImageUrl: string } | null;
    explorerEnabledAt: Date | null;
    explorerHiddenAt: Date | null;
};

const fakes = vi.hoisted(() => ({
    merchants: new Map<string, unknown>(),
    invalidateForMerchant: vi.fn(),
    list: vi.fn(),
}));

vi.mock("../../../infrastructure/persistence/postgres", () => ({ db: {} }));
vi.mock("../../../infrastructure/integrations/posthog/endpoints", () => ({
    queryExplorerCardViews: vi.fn(),
}));
vi.mock("../../../orchestration/context", async () => {
    const { ExplorerOrchestrator } = await import(
        "../../../orchestration/ExplorerOrchestrator"
    );
    const merchants = {
        setExplorerHidden: async (id: string, hidden: boolean) => {
            const row = fakes.merchants.get(id) as MerchantRow | undefined;
            if (!row) return null;
            const updated = {
                ...row,
                explorerHiddenAt: hidden
                    ? (row.explorerHiddenAt ?? new Date())
                    : null,
            };
            fakes.merchants.set(id, updated);
            return updated;
        },
    };
    return {
        OrchestrationContext: {
            orchestrators: {
                explorer: new ExplorerOrchestrator(
                    {} as never,
                    {} as never,
                    merchants as never,
                    {
                        invalidateForMerchant: fakes.invalidateForMerchant,
                    } as never
                ),
                sdkActivity: { list: fakes.list },
            },
        },
    };
});

import {
    resetMockBusinessSession,
    setMockBusinessSession,
    setMockPlatformAdmin,
} from "../../../../test/mock/common";
import { OrchestrationContext } from "../../../orchestration/context";
import { internalSdkActivityRoutes } from "./sdkActivity";

const CONFIG = { heroImageUrl: "https://cdn.example.com/a.jpg" };

type Caller = "platform admin" | "merchant" | "anonymous";

function seed(row: Partial<MerchantRow> = {}) {
    fakes.merchants.set(MERCHANT_ID, {
        id: MERCHANT_ID,
        domain: "example.com",
        explorerConfig: CONFIG,
        explorerEnabledAt: new Date("2026-12-01T00:00:00.000Z"),
        explorerHiddenAt: null,
        ...row,
    });
    fakes.invalidateForMerchant.mockClear();
}

function row(): MerchantRow {
    return fakes.merchants.get(MERCHANT_ID) as MerchantRow;
}

function call(
    path: string,
    {
        caller = "platform admin",
        method = "GET",
        body,
    }: { caller?: Caller; method?: string; body?: unknown } = {}
) {
    resetMockBusinessSession();
    setMockPlatformAdmin(caller === "platform admin");
    if (caller !== "anonymous") setMockBusinessSession({ wallet: WALLET });
    return internalSdkActivityRoutes.handle(
        new Request(`http://localhost${path}`, {
            method,
            headers: {
                "content-type": "application/json",
                ...(caller !== "anonymous" && { "x-business-auth": "token" }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        })
    );
}

const setHidden = (id: string, hidden: boolean, caller?: Caller) =>
    call(`/merchants/${id}/explorer`, {
        caller,
        method: "PUT",
        body: { hidden },
    });

describe("PUT /merchants/:merchantId/explorer", () => {
    beforeEach(() => seed());

    it("hides a merchant and keeps its explorer setup", async () => {
        const enabledAt = row().explorerEnabledAt;

        const response = await setHidden(MERCHANT_ID, true);

        expect(response.status).toBe(200);
        expect(row().explorerHiddenAt).toBeInstanceOf(Date);
        expect(row().explorerEnabledAt).toEqual(enabledAt);
        expect(row().explorerConfig).toEqual(CONFIG);
        expect(fakes.invalidateForMerchant).toHaveBeenCalledTimes(1);
    });

    it("hands the signed-in admin to the orchestrator as the actor", async () => {
        const setHiddenSpy = vi.spyOn(
            OrchestrationContext.orchestrators.explorer,
            "setHidden"
        );

        const response = await setHidden(MERCHANT_ID, true);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ id: MERCHANT_ID });
        expect(setHiddenSpy).toHaveBeenCalledWith(MERCHANT_ID, true, WALLET);
    });

    it("shows a hidden merchant again", async () => {
        seed({ explorerHiddenAt: new Date("2026-12-02T00:00:00.000Z") });

        const response = await setHidden(MERCHANT_ID, false);

        expect(response.status).toBe(200);
        expect(row().explorerHiddenAt).toBeNull();
        expect(row().explorerConfig).toEqual(CONFIG);
    });

    it("does not list a merchant whose own explorer is off when showing it", async () => {
        seed({
            explorerEnabledAt: null,
            explorerConfig: null,
            explorerHiddenAt: new Date("2026-12-02T00:00:00.000Z"),
        });

        const response = await setHidden(MERCHANT_ID, false);

        expect(response.status).toBe(200);
        expect(row().explorerHiddenAt).toBeNull();
        expect(row().explorerEnabledAt).toBeNull();
    });

    it("keeps the first hide date when hiding twice", async () => {
        const hiddenAt = new Date("2026-12-02T00:00:00.000Z");
        seed({ explorerHiddenAt: hiddenAt });

        await setHidden(MERCHANT_ID, true);

        expect(row().explorerHiddenAt).toEqual(hiddenAt);
    });

    it("answers 404 for a merchant that does not exist", async () => {
        const response = await setHidden(UNKNOWN_ID, true);

        expect(response.status).toBe(404);
        expect(fakes.invalidateForMerchant).not.toHaveBeenCalled();
    });

    it("refuses a merchant who is not a platform admin", async () => {
        const response = await setHidden(MERCHANT_ID, true, "merchant");

        expect(response.status).toBe(403);
        expect(row().explorerHiddenAt).toBeNull();
    });

    it("refuses a request without a session", async () => {
        const response = await setHidden(MERCHANT_ID, true, "anonymous");

        expect(response.status).toBe(401);
        expect(row().explorerHiddenAt).toBeNull();
    });
});

describe("GET /sdk-activity", () => {
    it("lists every merchant's SDK activity to a platform admin", async () => {
        const seenAt = new Date("2026-12-10T08:00:00.000Z");
        fakes.list.mockResolvedValue([
            {
                merchantId: MERCHANT_ID,
                name: "Example",
                domain: "example.com",
                explorerEnabled: true,
                explorerHidden: false,
                hasActiveCampaign: false,
                status: { kind: "active", lastSeenAt: seenAt },
                lastSeenAt: seenAt,
                watchStartedAt: new Date("2026-12-01T00:00:00.000Z"),
                pageCheck: null,
                silenceAlertedAt: null,
            },
        ]);

        const response = await call("/sdk-activity");

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            silenceThresholdDays: 4,
            merchants: [
                {
                    merchantId: MERCHANT_ID,
                    status: {
                        kind: "active",
                        lastSeenAt: seenAt.toISOString(),
                    },
                },
            ],
        });
    });

    it("refuses a merchant who is not a platform admin", async () => {
        const response = await call("/sdk-activity", { caller: "merchant" });

        expect(response.status).toBe(403);
    });
});
