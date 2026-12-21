import { describe, expect, it, vi } from "vitest";
import { firstQuery } from "../../../../test/mock/queryLog";
import { BusinessAccountRepository } from "./BusinessAccountRepository";

const { queries } = vi.hoisted(() => ({
    queries: [] as { sql: string; params: unknown[] }[],
}));

vi.mock("@backend-infrastructure", async () =>
    (await import("../../../../test/mock/queryLog")).infrastructureWithQueryLog(
        queries
    )
);

describe("BusinessAccountRepository.detachCredentialsIfEmailUnverified", () => {
    const detach = () =>
        firstQuery(queries, () =>
            new BusinessAccountRepository().detachCredentialsIfEmailUnverified(
                "acc-1"
            )
        );

    it("clears the wallet, TOTP and Shopify identity in one UPDATE", async () => {
        const { sql } = await detach();

        expect(sql).toMatch(/^update "business_accounts" set /);
        for (const column of [
            "wallet_address",
            "totp_secret_enc",
            "totp_activated_at",
            "totp_recovery_codes_hash",
            "shopify_user_id",
            "shopify_shop_domain",
        ]) {
            expect(sql).toContain(`"${column}" = $`);
        }
    });

    it("only touches an unverified account holding one of those credentials", async () => {
        const { sql } = await detach();

        expect(sql).toContain(
            '"business_accounts"."email_verified_at" is null and ("business_accounts"."wallet_address" is not null or "business_accounts"."totp_secret_enc" is not null or "business_accounts"."shopify_user_id" is not null)'
        );
    });
});

describe("BusinessAccountRepository.reserveTwoFactorAttempt", () => {
    const now = new Date("2026-12-17T10:00:00.000Z");
    const windowStartedBefore = new Date("2026-12-17T09:00:00.000Z");
    const elapsed =
        '("business_accounts"."two_factor_window_started_at" is null or "business_accounts"."two_factor_window_started_at" <= $';

    const reserve = () =>
        firstQuery(queries, () =>
            new BusinessAccountRepository().reserveTwoFactorAttempt({
                accountId: "acc-1",
                now,
                windowStartedBefore,
                maxAttempts: 5,
            })
        );

    it("restarts the counter at 1 with a fresh window once the window has elapsed", async () => {
        const { sql, params } = await reserve();

        expect(sql).toContain(
            `set "two_factor_attempts" = CASE WHEN ${elapsed}1) THEN 1 ELSE "business_accounts"."two_factor_attempts" + 1 END`
        );
        expect(sql).toContain(
            `"two_factor_window_started_at" = CASE WHEN ${elapsed}2) THEN $3 ELSE "business_accounts"."two_factor_window_started_at" END`
        );
        expect(params.slice(0, 3)).toEqual([
            windowStartedBefore.toISOString(),
            windowStartedBefore.toISOString(),
            now.toISOString(),
        ]);
    });

    it("counts up inside the window and blocks at the ceiling in the same UPDATE", async () => {
        const { sql, params } = await reserve();

        expect(sql).toMatch(/^update "business_accounts" set /);
        expect(sql).toContain(
            `where ("business_accounts"."id" = $5 and (${elapsed}6) or "business_accounts"."two_factor_attempts" < $7))`
        );
        expect(sql).toMatch(/returning "id"$/);
        expect(params.slice(4)).toEqual([
            "acc-1",
            windowStartedBefore.toISOString(),
            5,
        ]);
    });
});
