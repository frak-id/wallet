import { t } from "@backend-utils";

export type TableType = "demo_request" | "simulation" | "newsletter";

// Every field lands in the shared CRM base, so each one is length-capped.
const AirtableEmail = t.String({ format: "email", maxLength: 254 });
const AirtableText = t.String({ maxLength: 256 });

export const AirtableRequestBodyType = t.Union([
    t.Object({
        lastName: AirtableText,
        firstName: AirtableText,
        company: AirtableText,
        phone: t.String({ maxLength: 64 }),
        email: AirtableEmail,
        url: t.Optional(t.String({ maxLength: 2048 })),
        position: AirtableText,
        country: AirtableText,
    }),
    t.Object({
        lastName: AirtableText,
        firstName: AirtableText,
        company: AirtableText,
        phone: t.String({ maxLength: 64 }),
        email: AirtableEmail,
        url: t.Optional(t.String({ maxLength: 2048 })),
        visits: t.Number(),
        channels: t.Array(AirtableText, { maxItems: 32 }),
    }),
    t.Object({
        email: AirtableEmail,
    }),
]);

export type AirtableRequestBody = typeof AirtableRequestBodyType.static;

type AirtableTableConfig = {
    tableId: string;
    baseId: string;
};

export const AIRTABLE_CONFIG: Record<TableType, AirtableTableConfig> = {
    demo_request: {
        tableId:
            process.env.AIRTABLE_DEMO_REQUEST_TABLE_ID || "tbllje7E1oWyDjzhp",
        baseId: "appsfnUHGcLzwO4Bv",
    },
    simulation: {
        tableId:
            process.env.AIRTABLE_SIMULATION_TABLE_ID || "tblrcB9mxuJf6sinh",
        baseId: "appsfnUHGcLzwO4Bv",
    },
    newsletter: {
        tableId:
            process.env.AIRTABLE_NEWSLETTER_TABLE_ID || "tblEt670VPBhsVkXC",
        baseId: "appsfnUHGcLzwO4Bv",
    },
};
