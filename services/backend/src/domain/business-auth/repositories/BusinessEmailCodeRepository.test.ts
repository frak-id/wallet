import { describe, expect, it, vi } from "vitest";
import { firstQuery } from "../../../../test/mock/queryLog";
import { BusinessEmailCodeRepository } from "./BusinessEmailCodeRepository";

const { queries } = vi.hoisted(() => ({
    queries: [] as { sql: string; params: unknown[] }[],
}));

vi.mock("@backend-infrastructure", async () =>
    (await import("../../../../test/mock/queryLog")).infrastructureWithQueryLog(
        queries
    )
);

const AT = new Date("2026-12-17T10:00:00.000Z");
const repository = new BusinessEmailCodeRepository();

describe("BusinessEmailCodeRepository", () => {
    it("reserveAttempt increments only a live, unconsumed, under-cap code and returns its hash", async () => {
        const { sql, params } = await firstQuery(queries, () =>
            repository.reserveAttempt({
                accountId: "acc-1",
                purpose: "second_factor",
                now: AT,
                maxAttempts: 5,
            })
        );

        expect(sql).toMatch(
            /^update "business_email_codes" set "attempts" = "business_email_codes"\."attempts" \+ 1 where /
        );
        expect(sql).toContain('"business_email_codes"."consumed_at" is null');
        expect(sql).toContain('"business_email_codes"."expires_at" > $3');
        expect(sql).toContain('"business_email_codes"."attempts" < $4');
        expect(sql).toMatch(/returning "code_hash"$/);
        expect(params).toEqual(["acc-1", "second_factor", AT.toISOString(), 5]);
    });

    it("consume only flips an unconsumed row still carrying the compared hash", async () => {
        const { sql, params } = await firstQuery(queries, () =>
            repository.consume({
                accountId: "acc-1",
                purpose: "second_factor",
                codeHash: "hash-1",
            })
        );

        expect(sql).toMatch(/^update "business_email_codes" set "consumed_at"/);
        expect(sql).toContain('"business_email_codes"."consumed_at" is null');
        expect(sql).toContain('"business_email_codes"."code_hash" = $4');
        expect(sql).toMatch(/returning "id"$/);
        expect(params.slice(1)).toEqual(["acc-1", "second_factor", "hash-1"]);
    });

    it("claimSendSlot gates the upsert on the debounce and the hourly cap in one statement", async () => {
        const { sql } = await firstQuery(queries, () =>
            repository.claimSendSlot({
                accountId: "acc-1",
                purpose: "second_factor",
                codeHash: "hash-1",
                expiresAt: AT,
                sentAt: AT,
                lastSentBefore: AT,
                windowStartedBefore: AT,
                maxSendsPerWindow: 5,
            })
        );

        expect(sql).toMatch(/^insert into "business_email_codes" /);
        expect(sql).toContain('on conflict ("account_id","purpose") do update');
        expect(sql.split("do update set")[1]).not.toContain('"code_hash" =');
        expect(sql).toContain(
            'where ("business_email_codes"."last_sent_at" <= $11 and ("business_email_codes"."send_window_started_at" <= $12 or "business_email_codes"."send_count" < $13))'
        );
        expect(sql).toMatch(/returning "id"$/);
    });

    it("releaseSendSlot only touches the slot this send claimed", async () => {
        const { sql } = await firstQuery(queries, () =>
            repository.releaseSendSlot({
                accountId: "acc-1",
                purpose: "second_factor",
                codeHash: "hash-1",
                sentAt: AT,
                previousSentAt: new Date(0),
            })
        );

        expect(sql).toContain(
            '"send_count" = greatest("business_email_codes"."send_count" - 1, 0)'
        );
        expect(sql).toMatch(
            /and "business_email_codes"\."last_sent_at" = \$6\)$/
        );
    });
});
