import { describe, expect, it } from "vitest";
import {
    excludesSubscriptionOrders,
    extractMinPurchaseAmount,
    extractStartDate,
} from "./conditions";

const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

describe("extractMinPurchaseAmount", () => {
    it("reads a flat purchase.amount gte condition", () => {
        expect(
            extractMinPurchaseAmount([
                { field: "purchase.amount", operator: "gte", value: 50 },
            ])
        ).toBe(50);
    });

    it("walks nested groups and keeps the lowest threshold", () => {
        expect(
            extractMinPurchaseAmount({
                logic: "all",
                conditions: [
                    { field: "purchase.amount", operator: "gte", value: 80 },
                    {
                        logic: "any",
                        conditions: [
                            {
                                field: "purchase.amount",
                                operator: "gt",
                                value: 30,
                            },
                        ],
                    },
                ],
            })
        ).toBe(30);
    });

    it("returns undefined without a purchase gate", () => {
        expect(
            extractMinPurchaseAmount([
                { field: "user.isNew", operator: "eq", value: true },
            ])
        ).toBeUndefined();
    });
});

describe("extractStartDate", () => {
    it("reads a time.timestamp gte condition (unix seconds)", () => {
        const start = extractStartDate([
            {
                field: "time.timestamp",
                operator: "gte",
                value: unix("2025-02-01T00:00:00Z"),
            },
        ]);
        expect(start?.toISOString()).toBe("2025-02-01T00:00:00.000Z");
    });

    it("returns undefined without a start gate", () => {
        expect(extractStartDate([])).toBeUndefined();
    });
});

describe("excludesSubscriptionOrders", () => {
    it("reads the toggle the business app writes", () => {
        expect(
            excludesSubscriptionOrders([
                {
                    field: "purchase.isSubscription",
                    operator: "neq",
                    value: true,
                },
            ])
        ).toBe(true);
    });

    it("reads `eq false` and AND-ed nested groups", () => {
        expect(
            excludesSubscriptionOrders({
                logic: "all",
                conditions: [
                    {
                        logic: "all",
                        conditions: [
                            {
                                field: "purchase.isSubscription",
                                operator: "eq",
                                value: false,
                            },
                        ],
                    },
                ],
            })
        ).toBe(true);
    });

    it("ignores an exclusion an any-group or none-group does not require", () => {
        const condition = {
            field: "purchase.isSubscription",
            operator: "neq" as const,
            value: true,
        };
        expect(
            excludesSubscriptionOrders({
                logic: "any",
                conditions: [condition],
            })
        ).toBe(false);
        expect(
            excludesSubscriptionOrders({
                logic: "none",
                conditions: [condition],
            })
        ).toBe(false);
    });

    it("is false without the condition", () => {
        expect(excludesSubscriptionOrders([])).toBe(false);
        expect(
            excludesSubscriptionOrders([
                {
                    field: "purchase.isSubscription",
                    operator: "eq",
                    value: true,
                },
            ])
        ).toBe(false);
    });
});
