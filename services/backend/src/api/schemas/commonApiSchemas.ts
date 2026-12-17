import { t } from "@backend-utils";
import type { Static } from "elysia";

/**
 * A bare uuid for ids that reach a Postgres `uuid` column. The pattern also
 * rejects the `urn:uuid:` prefix the `uuid` format accepts but Postgres does not.
 */
export const UuidSchema = t.String({
    format: "uuid",
    pattern:
        "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
});

/**
 * Common param schema for merchant-scoped endpoints
 */
export const MerchantIdParamSchema = t.Object({
    merchantId: UuidSchema,
});
export type MerchantIdParam = Static<typeof MerchantIdParamSchema>;

/**
 * Common param schema for campaign-scoped endpoints under a merchant
 */
export const MerchantCampaignParamSchema = t.Object({
    merchantId: UuidSchema,
    campaignId: UuidSchema,
});
export type MerchantCampaignParam = Static<typeof MerchantCampaignParamSchema>;

/**
 * Purchase webhook routes take the merchant uuid, or the legacy hex product id
 * still configured on older plugin installs.
 */
export const MerchantWebhookParamSchema = t.Object({
    merchantId: t.Optional(
        t.Union([UuidSchema, t.String({ pattern: "^0x[0-9a-fA-F]+$" })])
    ),
});

/**
 * Common header schema for frak client identification
 */
export const FrakClientIdHeaderSchema = t.Object({
    "x-frak-client-id": t.Optional(t.String()),
});
export type FrakClientIdHeader = Static<typeof FrakClientIdHeaderSchema>;
