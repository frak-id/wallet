import type { PgTx } from "@backend-infrastructure";
import { describe, expect, it, vi } from "vitest";
import { firstQuery } from "../../../../test/mock/queryLog";
import { EmailVerificationRepository } from "./EmailVerificationRepository";

const { queries } = vi.hoisted(() => ({
    queries: [] as { sql: string; params: unknown[] }[],
}));

vi.mock("@backend-infrastructure", async () =>
    (await import("../../../../test/mock/queryLog")).infrastructureWithQueryLog(
        queries
    )
);

const AT = new Date("2026-12-17T10:00:00.000Z");
const repository = new EmailVerificationRepository();

describe("EmailVerificationRepository", () => {
    it("reserveAttempt increments only a live, unconsumed, under-cap challenge", async () => {
        const { sql, params } = await firstQuery(queries, () =>
            repository.reserveAttempt({
                groupId: "group-1",
                now: AT,
                maxAttempts: 5,
            })
        );

        expect(sql).toMatch(
            /^update "email_verification_codes" set "attempts" = "email_verification_codes"\."attempts" \+ 1 where /
        );
        expect(sql).toContain(
            '"email_verification_codes"."consumed_at" is null'
        );
        expect(sql).toContain('"email_verification_codes"."expires_at" > $2');
        expect(sql).toContain('"email_verification_codes"."attempts" < $3');
        expect(sql).toMatch(/returning "email", "code"$/);
        expect(params).toEqual(["group-1", AT.toISOString(), 5]);
    });

    it("claimSendSlot gates the upsert on the resend debounce", async () => {
        const { sql } = await firstQuery(queries, () =>
            repository.claimSendSlot({
                groupId: "group-1",
                email: "user@test.com",
                code: "ABC234",
                expiresAt: AT,
                sentAt: AT,
                lastSentBefore: AT,
            })
        );

        expect(sql).toContain(
            'on conflict ("group_id") do update set "last_sent_at" = $6 where "email_verification_codes"."last_sent_at" <= $7 returning "id"'
        );
    });

    it("lockUnconsumed row-locks only the unconsumed challenge for the code", async () => {
        const { db } = await import("@backend-infrastructure");
        const { sql } = await firstQuery(queries, () =>
            repository.lockUnconsumed(
                { groupId: "group-1", code: "ABC234" },
                db as unknown as PgTx
            )
        );

        expect(sql).toBe(
            'select "email" from "email_verification_codes" where ("email_verification_codes"."group_id" = $1 and "email_verification_codes"."code" = $2 and "email_verification_codes"."consumed_at" is null) for update'
        );
    });
});
