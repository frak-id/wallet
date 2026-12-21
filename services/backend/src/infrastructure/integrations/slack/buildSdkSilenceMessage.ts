import type { SdkPageCheckResult } from "../../../domain/merchant/sdkActivity";
import { escapeMrkdwn, field, slackDate } from "./mrkdwn";
import type { SlackMessage } from "./SlackClient";

export type SilentMerchant = {
    id: string;
    name: string;
    domain: string;
    lastSeenAt: Date | null;
    watchStartedAt: Date;
    pageCheck: SdkPageCheckResult | null;
};

type BuildOptions = {
    channel: string;
    stage?: string;
    businessUrl?: string;
};

/** Slack caps a message at 50 blocks: one header, a section per merchant, one overflow line. */
const MAX_LISTED = 40;

const PAGE_CHECK_LABEL: Record<SdkPageCheckResult, string> = {
    found: "Snippet found on the homepage",
    missing: "Snippet missing from the homepage",
    unreachable: "Homepage unreachable",
};

export function listedSilentMerchants<T>(merchants: readonly T[]): T[] {
    return merchants.slice(0, MAX_LISTED);
}

function merchantLabel(merchant: SilentMerchant, businessUrl?: string): string {
    const name = escapeMrkdwn(merchant.name);
    const label = businessUrl
        ? `<${businessUrl}/merchant/${merchant.id}|${name}>`
        : name;
    return `${label}\n${escapeMrkdwn(merchant.domain)}`;
}

function merchantSection(merchant: SilentMerchant, businessUrl?: string) {
    return {
        type: "section",
        fields: [
            field("Merchant", merchantLabel(merchant, businessUrl)),
            field(
                merchant.lastSeenAt ? "Last seen" : "Never seen",
                slackDate(merchant.lastSeenAt ?? merchant.watchStartedAt)
            ),
            field(
                "Homepage check",
                merchant.pageCheck
                    ? PAGE_CHECK_LABEL[merchant.pageCheck]
                    : "Not checked yet"
            ),
        ],
    };
}

export function buildSdkSilenceMessage(
    merchants: readonly SilentMerchant[],
    { channel, stage, businessUrl }: BuildOptions
): SlackMessage {
    const count = merchants.length;
    const prefix = stage ? `[${stage}] ` : "";
    const title = `${prefix}${count} live merchant${count === 1 ? "" : "s"} stopped running the Frak SDK`;
    const listed = listedSilentMerchants(merchants);
    const hidden = count - listed.length;
    const summary = listed
        .map(
            ({ name, domain }) =>
                `${escapeMrkdwn(name)} (${escapeMrkdwn(domain)})`
        )
        .join(", ");

    return {
        channel,
        text: `${title}: ${summary}${hidden > 0 ? ` and ${hidden} more` : ""}`,
        blocks: [
            {
                type: "header",
                text: { type: "plain_text", text: `⚠️ ${title}`, emoji: true },
            },
            ...listed.map((merchant) => merchantSection(merchant, businessUrl)),
            ...(hidden > 0
                ? [
                      {
                          type: "context",
                          elements: [
                              { type: "mrkdwn", text: `…and ${hidden} more` },
                          ],
                      },
                  ]
                : []),
        ],
    };
}
