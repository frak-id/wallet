import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FRAK_MERCHANT_ID } from "../domain/merchant/constants";
import type { SdkActivityMerchant } from "../domain/merchant/repositories/SdkActivityRepository";
import type {
    SdkActivityRecord,
    SdkPageCheck,
    SdkPageCheckResult,
} from "../domain/merchant/sdkActivity";
import { SdkActivityOrchestrator } from "./SdkActivityOrchestrator";

vi.mock("@backend-infrastructure", () => ({
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const DAY = 24 * 60 * 60 * 1000;
const START = new Date("2026-12-01T00:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const at = (days: number) => new Date(START.getTime() + days * DAY);
const dailyRun = (days: number, jitterMs: number) =>
    new Date(at(days).getTime() + 8 * HOUR + jitterMs);

type Seed = {
    id: string;
    name?: string;
    explorerEnabled?: boolean;
    explorerHidden?: boolean;
    campaign?: boolean;
    lastSeenAt?: Date | null;
    unstarted?: boolean;
};

beforeEach(() => {
    vi.stubEnv("SLACK_MERCHANT_ALERTS_CHANNEL", "merchant-alerts");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

function setup(seeds: Seed[]) {
    const rows = seeds.map((seed) => ({
        merchant: {
            id: seed.id,
            name: seed.name ?? seed.id,
            domain: `${seed.id}.example.com`,
            explorerEnabled: seed.explorerEnabled ?? false,
            explorerHidden: seed.explorerHidden ?? false,
        } satisfies SdkActivityMerchant,
        record: {
            merchantId: seed.id,
            watchStartedAt: START,
            lastSeenAt: seed.lastSeenAt ?? null,
            pageCheck: null,
            silenceAlertedAt: null,
        } as SdkActivityRecord,
    }));
    const unstarted = new Set(
        seeds.filter((seed) => seed.unstarted).map((seed) => seed.id)
    );
    const row = (id: string) => {
        const found = rows.find((candidate) => candidate.merchant.id === id);
        if (!found) throw new Error(`unknown merchant ${id}`);
        return found;
    };
    const sdkActivity = {
        startWatchingNewMerchants: vi.fn(async (now: Date): Promise<void> => {
            for (const { record } of rows) {
                if (unstarted.has(record.merchantId)) {
                    record.watchStartedAt = now;
                }
            }
            unstarted.clear();
        }),
        restartWatchUntilLive: vi.fn(
            async (liveIds: string[], now: Date): Promise<void> => {
                for (const { record } of rows) {
                    if (record.lastSeenAt === null) {
                        if (!liveIds.includes(record.merchantId)) {
                            record.watchStartedAt = now;
                        }
                    }
                }
            }
        ),
        findAllWithMerchant: vi.fn(async () =>
            rows.map(({ merchant, record }) => ({ merchant, record }))
        ),
        savePageCheck: vi.fn(async (id: string, pageCheck: SdkPageCheck) => {
            row(id).record = { ...row(id).record, pageCheck };
        }),
        markAlerted: vi.fn(async (ids: string[], when: Date) => {
            for (const id of ids) {
                row(id).record = { ...row(id).record, silenceAlertedAt: when };
            }
        }),
    };
    const withCampaign = new Set(
        seeds.filter((seed) => seed.campaign).map((seed) => seed.id)
    );
    const campaignRules = {
        findMerchantIdsWithActiveCampaign: vi.fn(async () => withCampaign),
    };
    const result = { value: "missing" as SdkPageCheckResult };
    const checkHomepage = vi.fn(async () => result.value);
    const slack = { postMessage: vi.fn().mockResolvedValue(true) };
    const orchestrator = new SdkActivityOrchestrator(
        sdkActivity as never,
        campaignRules as never,
        checkHomepage,
        slack
    );
    const posted = () =>
        slack.postMessage.mock.calls.map(([message]) =>
            JSON.stringify(message)
        );
    return {
        orchestrator,
        sdkActivity,
        checkHomepage,
        slack,
        posted,
        result,
        see: (id: string, when: Date) => {
            row(id).record = { ...row(id).record, lastSeenAt: when };
        },
        publishCampaign: (id: string) => withCampaign.add(id),
        alertedIds: () =>
            rows
                .filter(({ record }) => record.silenceAlertedAt !== null)
                .map(({ merchant }) => merchant.id),
    };
}

describe("SdkActivityOrchestrator.runSilenceCheck", () => {
    it("posts one message naming every newly silent live merchant", async () => {
        const { orchestrator, slack, posted } = setup([
            { id: "shop", name: "Shop", campaign: true },
            { id: "boutique", name: "Boutique", campaign: true },
        ]);

        const run = await orchestrator.runSilenceCheck(at(5));

        expect(slack.postMessage).toHaveBeenCalledTimes(1);
        expect(slack.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ channel: "merchant-alerts" })
        );
        expect(posted()[0]).toContain("Shop");
        expect(posted()[0]).toContain("Boutique");
        expect(posted()[0]).toContain("Snippet missing from the homepage");
        expect(run).toMatchObject({ silent: 2, listed: 2, delivered: true });
    });

    it("skips merchants that are not live, not silent, or Frak's own", async () => {
        const { orchestrator, checkHomepage, slack } = setup([
            { id: "dormant" },
            { id: "unlisted", explorerEnabled: true },
            { id: "recent", campaign: true, lastSeenAt: at(4) },
            { id: FRAK_MERCHANT_ID, campaign: true },
        ]);

        const run = await orchestrator.runSilenceCheck(at(5));

        expect(run).toMatchObject({ silent: 0, listed: 0, delivered: false });
        expect(checkHomepage).not.toHaveBeenCalled();
        expect(slack.postMessage).not.toHaveBeenCalled();
    });

    it("waits for the four days of silence before alerting", async () => {
        const { orchestrator, slack } = setup([{ id: "shop", campaign: true }]);

        await orchestrator.runSilenceCheck(at(3));

        expect(slack.postMessage).not.toHaveBeenCalled();
    });

    it("gives a never-seen merchant four days from the moment it went live", async () => {
        const { orchestrator, slack, publishCampaign } = setup([
            { id: "shop" },
        ]);

        await orchestrator.runSilenceCheck(at(30));
        publishCampaign("shop");
        await orchestrator.runSilenceCheck(at(30.5));
        await orchestrator.runSilenceCheck(at(33));
        expect(slack.postMessage).not.toHaveBeenCalled();

        await orchestrator.runSilenceCheck(at(34.6));
        expect(slack.postMessage).toHaveBeenCalledTimes(1);
    });

    it("does not move the watch start of a live merchant", async () => {
        const { orchestrator, sdkActivity } = setup([
            { id: "shop", campaign: true },
            { id: "dormant" },
        ]);

        await orchestrator.runSilenceCheck(at(5));

        expect(sdkActivity.restartWatchUntilLive).toHaveBeenCalledWith(
            ["shop"],
            at(5)
        );
    });

    it("does not alert again on the next run", async () => {
        const { orchestrator, slack } = setup([{ id: "shop", campaign: true }]);

        await orchestrator.runSilenceCheck(at(5));
        const rerun = await orchestrator.runSilenceCheck(at(5.1));

        expect(slack.postMessage).toHaveBeenCalledTimes(1);
        expect(rerun).toMatchObject({ listed: 0, delivered: false });
    });

    it("marks merchants alerted only when Slack delivered the message", async () => {
        const { orchestrator, slack, sdkActivity } = setup([
            { id: "shop", campaign: true },
        ]);
        slack.postMessage.mockResolvedValueOnce(false);

        await orchestrator.runSilenceCheck(at(5));
        expect(sdkActivity.markAlerted).not.toHaveBeenCalled();

        await orchestrator.runSilenceCheck(at(5.125));
        expect(slack.postMessage).toHaveBeenCalledTimes(2);
        expect(sdkActivity.markAlerted).toHaveBeenCalledWith(
            ["shop"],
            at(5.125)
        );
    });

    it("marks only the merchants the message names and alerts the rest next run", async () => {
        const seeds = Array.from({ length: 45 }, (_, i) => ({
            id: `m${String(i).padStart(2, "0")}`,
            campaign: true,
        }));
        const { orchestrator, slack, alertedIds, posted } = setup(seeds);

        const first = await orchestrator.runSilenceCheck(at(5));

        expect(first).toMatchObject({ silent: 45, listed: 40 });
        expect(alertedIds()).toEqual(seeds.slice(0, 40).map(({ id }) => id));
        expect(posted()[0]).toContain("m39");
        expect(posted()[0]).not.toContain("m40.example.com");

        const second = await orchestrator.runSilenceCheck(at(5.1));

        expect(second).toMatchObject({ listed: 5, delivered: true });
        expect(slack.postMessage).toHaveBeenCalledTimes(2);
        expect(posted()[1]).toContain("m44");
        expect(alertedIds()).toHaveLength(45);
    });

    it("posts nothing and marks nothing alerted when the channel is empty", async () => {
        vi.stubEnv("SLACK_MERCHANT_ALERTS_CHANNEL", "");
        const { orchestrator, slack, sdkActivity } = setup([
            { id: "shop", campaign: true },
        ]);

        const run = await orchestrator.runSilenceCheck(at(5));

        expect(slack.postMessage).not.toHaveBeenCalled();
        expect(sdkActivity.markAlerted).not.toHaveBeenCalled();
        expect(run).toMatchObject({ silent: 1, listed: 0, delivered: false });
    });

    it("alerts again when a merchant is seen again and then goes silent", async () => {
        const { orchestrator, slack, see } = setup([
            { id: "shop", campaign: true },
        ]);

        await orchestrator.runSilenceCheck(at(5));
        see("shop", at(6));
        await orchestrator.runSilenceCheck(at(8));
        await orchestrator.runSilenceCheck(at(10.5));

        expect(slack.postMessage).toHaveBeenCalledTimes(2);
    });

    it("alerts with an unreachable homepage instead of failing the run", async () => {
        const { orchestrator, result, posted } = setup([
            { id: "shop", campaign: true },
        ]);
        result.value = "unreachable";

        const run = await orchestrator.runSilenceCheck(at(5));

        expect(run.delivered).toBe(true);
        expect(posted()[0]).toContain("Homepage unreachable");
    });

    it("checks a homepage at most once a day", async () => {
        const { orchestrator, checkHomepage, slack } = setup([
            { id: "shop", campaign: true },
        ]);
        slack.postMessage.mockResolvedValue(false);

        await orchestrator.runSilenceCheck(at(5));
        await orchestrator.runSilenceCheck(at(5.5));
        await orchestrator.runSilenceCheck(at(6.1));

        expect(checkHomepage).toHaveBeenCalledTimes(2);
    });

    it("checks a silent merchant again at the next daily run despite millisecond jitter", async () => {
        const { orchestrator, checkHomepage } = setup([
            { id: "shop", campaign: true },
        ]);

        await orchestrator.runSilenceCheck(dailyRun(5, 50));
        await orchestrator.runSilenceCheck(dailyRun(6, 10));

        expect(checkHomepage).toHaveBeenCalledTimes(2);
    });

    it("alerts a never-seen live merchant at the fourth daily run after its row was created", async () => {
        const { orchestrator, slack } = setup([
            { id: "shop", campaign: true, unstarted: true },
        ]);

        await orchestrator.runSilenceCheck(dailyRun(0, 200));
        await orchestrator.runSilenceCheck(dailyRun(3, 10));
        expect(slack.postMessage).not.toHaveBeenCalled();

        await orchestrator.runSilenceCheck(dailyRun(4, 10));
        expect(slack.postMessage).toHaveBeenCalledTimes(1);
    });

    it("alerts a merchant that went live between two daily runs between three and four days later", async () => {
        const { orchestrator, slack, publishCampaign } = setup([
            { id: "shop" },
        ]);

        await orchestrator.runSilenceCheck(dailyRun(0, 200));
        publishCampaign("shop");
        await orchestrator.runSilenceCheck(dailyRun(1, 10));
        await orchestrator.runSilenceCheck(dailyRun(3, 10));
        expect(slack.postMessage).not.toHaveBeenCalled();

        await orchestrator.runSilenceCheck(dailyRun(4, 10));
        expect(slack.postMessage).toHaveBeenCalledTimes(1);
    });

    it("never runs more than five homepage checks at once", async () => {
        const { orchestrator, checkHomepage } = setup(
            Array.from({ length: 12 }, (_, i) => ({
                id: `m${i}`,
                campaign: true,
            }))
        );
        let inFlight = 0;
        let peak = 0;
        checkHomepage.mockImplementation(async () => {
            inFlight++;
            peak = Math.max(peak, inFlight);
            await new Promise((resolve) => setTimeout(resolve, 1));
            inFlight--;
            return "found";
        });

        await orchestrator.runSilenceCheck(at(5));

        expect(checkHomepage).toHaveBeenCalledTimes(12);
        expect(peak).toBe(5);
    });
});

describe("SdkActivityOrchestrator.list", () => {
    it("returns one view per merchant with its liveness, explorer state and status", async () => {
        const { orchestrator } = setup([
            {
                id: "shop",
                explorerEnabled: true,
                explorerHidden: true,
                lastSeenAt: at(4),
            },
            { id: "boutique", campaign: true },
        ]);

        const views = await orchestrator.list(at(5));

        expect(views).toEqual([
            expect.objectContaining({
                merchantId: "shop",
                explorerEnabled: true,
                explorerHidden: true,
                hasActiveCampaign: false,
                status: { kind: "active", lastSeenAt: at(4) },
            }),
            expect.objectContaining({
                merchantId: "boutique",
                explorerEnabled: false,
                explorerHidden: false,
                hasActiveCampaign: true,
                status: { kind: "silent", since: START, lastSeenAt: null },
                pageCheck: null,
            }),
        ]);
    });

    it("performs no write", async () => {
        const { orchestrator, sdkActivity, slack, checkHomepage } = setup([
            { id: "shop", campaign: true },
        ]);

        await orchestrator.list(at(5));

        expect(sdkActivity.startWatchingNewMerchants).not.toHaveBeenCalled();
        expect(sdkActivity.restartWatchUntilLive).not.toHaveBeenCalled();
        expect(sdkActivity.savePageCheck).not.toHaveBeenCalled();
        expect(sdkActivity.markAlerted).not.toHaveBeenCalled();
        expect(checkHomepage).not.toHaveBeenCalled();
        expect(slack.postMessage).not.toHaveBeenCalled();
    });
});
