import type { Page, Route } from "@playwright/test";
import { mockAddress } from "./sessions";

const BACKEND_URL = /^https:\/\/backend\.[^/]*frak\.id\//;

export async function mockDefaultApiRoutes(page: Page, baseURL?: string) {
    // Registered first so every mock below wins (Playwright tries the newest route first).
    // An unmocked backend read would 401 the mock token and open the re-auth modal.
    await page.route(BACKEND_URL, (route) => route.abort());
    await Promise.all([
        mockAnalytics(page),
        mockBackendAuth(page),
        mockBackendBalance(page),
        mockBackendNotifications(page),
        mockBackendSession(page),
        mockBackendMerchant(page),
        mockRemoteImages(page, baseURL),
        mockRpc(page),
        mockWebSocket(page),
    ]);
}

// 1x1 opaque PNG. Product and merchant art comes from merchant CDNs, and a
// visual suite that reaches the network is slow and non-deterministic.
const PIXEL = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAoMBgDTD2qgAAAAASUVORK5CYII=",
    "base64"
);

const IMAGE_PATH = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

async function mockRemoteImages(page: Page, baseURL?: string) {
    // Compared against the page's own origin, so first-party assets keep
    // rendering under every supported base URL.
    const appOrigin = baseURL ? new URL(baseURL).origin : null;

    await page.route(
        (url) => IMAGE_PATH.test(url.pathname) && url.origin !== appOrigin,
        (route) =>
            route.fulfill({
                status: 200,
                contentType: "image/png",
                body: PIXEL,
            })
    );
}

/**
 * Ids the FrakContext v2 codec accepts. It rejects anything that is not a
 * lower-case UUID (`sdk/core/src/context/frakContextV2Codec.ts`) by returning
 * a null link, which no assertion sees: the CTAs stay enabled through
 * `canHandOff` and every local-path branch goes unexercised. Asserted at load
 * so a bad fixture is a hard failure rather than silent dead coverage.
 */
export const MERCHANT_ID = "550e8400-e29b-41d4-a716-446655440000";
export const CLIENT_ID = "550e8400-e29b-41d4-a716-446655440001";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
for (const [name, id] of [
    ["MERCHANT_ID", MERCHANT_ID],
    ["CLIENT_ID", CLIENT_ID],
] as const) {
    if (!UUID.test(id)) {
        throw new Error(
            `${name} must be a lower-case UUID or the sharing link silently resolves to null: ${id}`
        );
    }
}

/** Merchant identity the sharing page renders when no `appName` overrides it. */
export const merchantResolveFixture = {
    merchantId: MERCHANT_ID,
    productId: "0xabcd",
    name: "Acme Store",
    domain: "acme.example.com",
    allowedDomains: ["acme.example.com"],
    sdkConfig: {
        name: "Acme Store",
        currency: "eur",
        lang: "fr",
    },
} as const;

/** The referrer payout the sharing page renders; specs wait on this number. */
export const REFERRER_REWARD_EUR = 12;

const payout = (eur: number) => ({
    payoutType: "fixed",
    amount: { amount: eur, eurAmount: eur, usdAmount: eur, gbpAmount: eur },
});

/**
 * One live fixed-payout campaign. `conditions: []` keeps it started and
 * unexpired, so `selectBestReward` always returns it.
 */
const estimatedRewardsFixture = {
    rewards: [
        {
            campaignId: "camp-1",
            name: "Referral",
            interactionTypeKey: "purchase",
            conditions: [],
            referrer: payout(REFERRER_REWARD_EUR),
            referee: payout(REFERRER_REWARD_EUR / 2),
        },
    ],
} as const;

/** Whole value of the plan fixture: 10 on the first payment, then 5 on each of 4 renewals. */
export const PLAN_REWARD_EUR = 30;

/** Money of the mixed plan fixture: the first payment only, its renewals are an uncapped percentage. */
export const PLAN_FLOOR_EUR = 10;

type PlanSteps = { from: number; to: number; referrer: object }[];

async function mockSubscriptionCampaign(page: Page, steps: PlanSteps) {
    await page.route("**/*/user/merchant/estimated-rewards*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                rewards: [
                    {
                        campaignId: "camp-plan",
                        name: "Subscription",
                        interactionTypeKey: "purchase",
                        conditions: [],
                        referrer: steps[0]?.referrer,
                        subscription: { stepBy: "cycle", steps },
                    },
                ],
            }),
        })
    );
}

/** A subscription campaign: the offer-level referrer is the first payment only. */
export async function mockPlanReward(page: Page) {
    await mockSubscriptionCampaign(page, [
        { from: 1, to: 1, referrer: payout(10) },
        { from: 2, to: 5, referrer: payout(5) },
    ]);
}

/** A subscription whose renewals are an uncapped percentage: only its money is a sure figure. */
export async function mockPlanFloorReward(page: Page) {
    await mockSubscriptionCampaign(page, [
        { from: 1, to: 1, referrer: payout(PLAN_FLOOR_EUR) },
        {
            from: 2,
            to: 5,
            referrer: {
                payoutType: "percentage",
                percent: 20,
                percentOf: "purchase_amount",
            },
        },
    ]);
}

/** No campaign to select, so the reward query settles with nothing to show. */
export async function mockNoReward(page: Page) {
    await page.route("**/*/user/merchant/estimated-rewards*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ rewards: [] }),
        })
    );
}

async function mockBackendMerchant(page: Page) {
    await page.route("**/*/user/merchant/resolve*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(merchantResolveFixture),
        })
    );

    await page.route("**/*/user/merchant/estimated-rewards*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(estimatedRewardsFixture),
        })
    );

    await page.route("**/*/user/merchant/referral-status*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ status: "none" }),
        })
    );
}

async function mockAnalytics(page: Page) {
    await page.route("https://e.frak.id/**", (route) =>
        route.fulfill({ status: 200, body: '{"status":"Ok"}' })
    );
}

async function mockBackendAuth(page: Page) {
    await page.route("**/*/wallet/auth/*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ success: true }),
        })
    );
}

async function mockBackendBalance(page: Page) {
    await page.route("**/*/wallet/balance", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                total: {
                    amount: 12.5,
                    eurAmount: 12.5,
                    usdAmount: 13.6,
                    gbpAmount: 10.9,
                },
                balances: [],
            }),
        })
    );
}

async function mockBackendNotifications(page: Page) {
    await page.route("**/*/wallet/notifications/tokens/*", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ tokens: [] }),
        })
    );
}

async function mockBackendSession(page: Page) {
    const json = (body: unknown) => (route: Route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(body),
        });
    await page.route("**/*/wallet/pairings/list", json([]));
    await page.route(
        "**/*/wallet/referral/status*",
        json({
            ownedCode: null,
            crossMerchantReferrer: null,
            merchantReferrer: null,
        })
    );
    await page.route(
        "**/*/wallet/rewards/history*",
        json({ items: [], totalCount: 0 })
    );
}

// Without SST secrets the app has no eRPC or dRPC key and falls back to the chain's public RPC.
const RPC_URL =
    /^https:\/\/(erpc\.gcp[^/]*\.frak\.id\/nexus-rpc\/evm\/|lb\.drpc\.org\/|[^/]+\.arbitrum\.io\/rpc)/;

// The smart account resolves its address with a `to`-less eth_call (permissionless `getSenderAddress`); until it answers, wagmi never connects and every address-keyed query stays disabled.
const SENDER_ADDRESS_RESULT = `0x${mockAddress.slice(2).padStart(64, "0")}`;

async function mockRpc(page: Page) {
    await page.route(
        (url) => RPC_URL.test(url.href),
        (route) => {
            const request = route.request();
            if (request.method() !== "POST") {
                return route.continue();
            }

            type RpcRequest = {
                id?: number;
                method?: string;
                params?: [{ to?: string }?, ...unknown[]];
            };
            const body = request.postDataJSON() as
                | RpcRequest
                | RpcRequest[]
                | null;

            if (!body) return route.continue();

            const requests = Array.isArray(body) ? body : [body];
            const responses = requests.map((req) => ({
                jsonrpc: "2.0" as const,
                id: req.id,
                result:
                    req.method === "eth_call" && !req.params?.[0]?.to
                        ? SENDER_ADDRESS_RESULT
                        : "0x0",
            }));

            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify(
                    responses.length === 1 ? responses[0] : responses
                ),
            });
        }
    );
}

async function mockWebSocket(page: Page) {
    await page.routeWebSocket("**/*/ws*", (ws) => {
        ws.onMessage(() => {});
    });
}
