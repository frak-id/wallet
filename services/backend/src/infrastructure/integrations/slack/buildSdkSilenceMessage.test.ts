import { describe, expect, it } from "vitest";
import {
    buildSdkSilenceMessage,
    listedSilentMerchants,
    type SilentMerchant,
} from "./buildSdkSilenceMessage";

const SEEN_AT = new Date("2026-12-10T08:00:00.000Z");
const WATCH_STARTED_AT = new Date("2026-12-01T00:00:00.000Z");

const acme: SilentMerchant = {
    id: "m-1",
    name: "Acme & Co",
    domain: "acme.com",
    lastSeenAt: SEEN_AT,
    watchStartedAt: WATCH_STARTED_AT,
    pageCheck: "missing",
};

const options = {
    channel: "merchant-alerts",
    businessUrl: "https://business.frak.id",
};

type Section = { type: string; fields: { text: string }[] };

function sections(merchants: SilentMerchant[], stage?: string) {
    const message = buildSdkSilenceMessage(merchants, { ...options, stage });
    const blocks = message.blocks as [{ text: { text: string } }, ...Section[]];
    return {
        message,
        header: blocks[0].text.text,
        sections: blocks.slice(1) as Section[],
    };
}

describe("buildSdkSilenceMessage", () => {
    it("lists a silent merchant with its link, last seen and homepage check", () => {
        const { message, header, sections: listed } = sections([acme]);

        expect(message.channel).toBe("merchant-alerts");
        expect(message.text).toBe(
            "1 live merchant stopped running the Frak SDK: Acme &amp; Co (acme.com)"
        );
        expect(header).toBe("⚠️ 1 live merchant stopped running the Frak SDK");
        expect(
            listed.map((section) => section.fields.map((f) => f.text))
        ).toEqual([
            [
                "*Merchant*\n<https://business.frak.id/merchant/m-1|Acme &amp; Co>\nacme.com",
                `*Last seen*\n<!date^${SEEN_AT.getTime() / 1000}^{date_short_pretty} at {time}|2026-12-10T08:00:00.000Z>`,
                "*Homepage check*\nSnippet missing from the homepage",
            ],
        ]);
    });

    it("falls back to the watch start for a merchant never seen and flags a missing check", () => {
        const { sections: listed } = sections([
            { ...acme, lastSeenAt: null, pageCheck: null },
        ]);

        const texts = listed[0]?.fields.map((f) => f.text);
        expect(texts?.[1]).toBe(
            `*Never seen*\n<!date^${WATCH_STARTED_AT.getTime() / 1000}^{date_short_pretty} at {time}|2026-12-01T00:00:00.000Z>`
        );
        expect(texts?.[2]).toBe("*Homepage check*\nNot checked yet");
    });

    it("puts every newly silent merchant in one message and escapes their names", () => {
        const {
            message,
            header,
            sections: listed,
        } = sections(
            [
                acme,
                {
                    ...acme,
                    id: "m-2",
                    name: "<b>Evil</b>",
                    domain: "evil.test",
                    pageCheck: "unreachable",
                },
            ],
            "staging"
        );

        expect(header).toBe(
            "⚠️ [staging] 2 live merchants stopped running the Frak SDK"
        );
        expect(message.text).toContain("&lt;b&gt;Evil&lt;/b&gt; (evil.test)");
        expect(listed).toHaveLength(2);
        expect(listed[1]?.fields[2]?.text).toBe(
            "*Homepage check*\nHomepage unreachable"
        );
    });

    it("stays within Slack's block limit for a large batch", () => {
        const many = Array.from({ length: 80 }, (_, i) => ({
            ...acme,
            id: `m-${i}`,
        }));

        const message = buildSdkSilenceMessage(many, options);

        expect(message.blocks?.length).toBeLessThanOrEqual(50);
        expect(JSON.stringify(message.blocks)).toContain("and 40 more");
    });

    it("names exactly the merchants it lists", () => {
        const many = Array.from({ length: 80 }, (_, i) => ({
            ...acme,
            id: `m-${i}`,
        }));

        const named = listedSilentMerchants(many);
        const { sections: listed } = sections(many);

        expect(named).toEqual(many.slice(0, 40));
        expect(listed.filter((block) => block.type === "section")).toHaveLength(
            named.length
        );
    });
});
