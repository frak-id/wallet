import { log } from "@backend-infrastructure";
import type { CampaignRuleRepository } from "../domain/campaign/repositories/CampaignRuleRepository";
import { FRAK_MERCHANT_ID } from "../domain/merchant/constants";
import type {
    SdkActivityMerchant,
    SdkActivityRepository,
} from "../domain/merchant/repositories/SdkActivityRepository";
import {
    needsPageCheck,
    needsSilenceAlert,
    type SdkActivityRecord,
    type SdkPageCheckResult,
    sdkActivityStatus,
    startOfUtcHour,
} from "../domain/merchant/sdkActivity";
import {
    buildSdkSilenceMessage,
    listedSilentMerchants,
    type SlackClient,
    slackStageLabel,
} from "../infrastructure/integrations/slack";
import type { SdkActivityView } from "./schemas";

const PAGE_CHECK_CONCURRENCY = 5;

export const MERCHANT_ALERTS_CHANNEL = "merchant-alerts";

export type HomepageChecker = (domain: string) => Promise<SdkPageCheckResult>;

export type SdkSilenceRun = {
    silent: number;
    pageChecks: number;
    listed: number;
    delivered: boolean;
};

type Entry = {
    record: SdkActivityRecord;
    merchant: SdkActivityMerchant;
    hasActiveCampaign: boolean;
    live: boolean;
};

async function forEachConcurrently<T extends object>(
    items: readonly T[],
    limit: number,
    run: (item: T) => Promise<void>
): Promise<void> {
    const queue = [...items];
    const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
            await run(item);
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(limit, queue.length) }, worker)
    );
}

function toView(
    { record, merchant, hasActiveCampaign }: Entry,
    now: Date
): SdkActivityView {
    return {
        merchantId: merchant.id,
        name: merchant.name,
        domain: merchant.domain,
        explorerEnabled: merchant.explorerEnabled,
        explorerHidden: merchant.explorerHidden,
        hasActiveCampaign,
        status: sdkActivityStatus(record, now),
        lastSeenAt: record.lastSeenAt,
        watchStartedAt: record.watchStartedAt,
        pageCheck: record.pageCheck,
        silenceAlertedAt: record.silenceAlertedAt,
    };
}

export class SdkActivityOrchestrator {
    constructor(
        private readonly sdkActivity: SdkActivityRepository,
        private readonly campaignRules: CampaignRuleRepository,
        private readonly checkHomepage: HomepageChecker,
        private readonly slack: Pick<SlackClient, "postMessage">,
        /** `null` outside production: the alert is logged instead of posted. */
        private readonly alertChannel: string | null
    ) {}

    async list(now: Date): Promise<SdkActivityView[]> {
        const withCampaign =
            await this.campaignRules.findMerchantIdsWithActiveCampaign(now);
        const entries = await this.load(now, withCampaign);
        return entries.map((entry) => toView(entry, now));
    }

    async runSilenceCheck(runAt: Date): Promise<SdkSilenceRun> {
        const now = startOfUtcHour(runAt);
        const withCampaign =
            await this.campaignRules.findMerchantIdsWithActiveCampaign(now);
        await this.sdkActivity.startWatchingNewMerchants(now);
        await this.sdkActivity.restartWatchUntilLive(
            [...withCampaign].filter((id) => id !== FRAK_MERCHANT_ID),
            now
        );

        const silent = (await this.load(now, withCampaign)).filter(
            (entry) =>
                entry.live &&
                sdkActivityStatus(entry.record, now).kind === "silent"
        );
        const toCheck = silent.filter(({ record }) =>
            needsPageCheck(record, now)
        );
        await forEachConcurrently(
            toCheck,
            PAGE_CHECK_CONCURRENCY,
            async (entry) => {
                const pageCheck = {
                    result: await this.checkHomepage(entry.merchant.domain),
                    checkedAt: now,
                };
                await this.sdkActivity.savePageCheck(
                    entry.merchant.id,
                    pageCheck
                );
                entry.record = { ...entry.record, pageCheck };
            }
        );

        const toAlert = silent.filter(({ record }) =>
            needsSilenceAlert(record, now)
        );
        return {
            silent: silent.length,
            pageChecks: toCheck.length,
            ...(await this.alert(toAlert, now)),
        };
    }

    private async load(
        now: Date,
        withCampaign: ReadonlySet<string>
    ): Promise<Entry[]> {
        const rows = await this.sdkActivity.findAllWithMerchant(now);
        return rows.map(({ record, merchant }) => ({
            record,
            merchant,
            hasActiveCampaign: withCampaign.has(merchant.id),
            live:
                withCampaign.has(merchant.id) &&
                merchant.id !== FRAK_MERCHANT_ID,
        }));
    }

    private async alert(
        entries: Entry[],
        now: Date
    ): Promise<Pick<SdkSilenceRun, "listed" | "delivered">> {
        if (entries.length === 0) return { listed: 0, delivered: false };
        const channel = this.alertChannel;
        if (!channel) {
            log.info(
                { merchants: entries.map(({ merchant }) => merchant.id) },
                "sdk silence alert not posted outside production"
            );
            return { listed: 0, delivered: false };
        }
        const listed = listedSilentMerchants(entries);
        const delivered = await this.slack.postMessage(
            buildSdkSilenceMessage(
                entries.map(({ record, merchant }) => ({
                    ...merchant,
                    lastSeenAt: record.lastSeenAt,
                    watchStartedAt: record.watchStartedAt,
                    pageCheck: record.pageCheck?.result ?? null,
                })),
                {
                    channel,
                    stage: slackStageLabel(),
                    businessUrl: process.env.BUSINESS_URL,
                }
            )
        );
        const merchantIds = listed.map(({ merchant }) => merchant.id);
        log.info({ delivered, merchants: merchantIds }, "sdk silence alert");
        if (delivered) await this.sdkActivity.markAlerted(merchantIds, now);
        return { listed: listed.length, delivered };
    }
}
