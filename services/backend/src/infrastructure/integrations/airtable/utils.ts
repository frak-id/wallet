import { log } from "@backend-infrastructure/external/logger";
import type { AirtableRequestBody } from "./config";

const AIRTABLE_FIELD_MAPPING: Record<string, string> = {
    lastName: "Last Name",
    firstName: "First Name",
    company: "Company",
    phone: "Phone",
    email: "Email",
    url: "Company Website URL",
    position: "Position",
    country: "Country",
    visits: "Average Website Visitors",
    channels: "Acquisition Channels",
};

/** Airtable string literals honour backslash escapes, so the backslash must be escaped before the quote. */
function toAirtableStringLiteral(value: string): string {
    return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

export function emailMatchFormula(email: string): string {
    return `LOWER({Email}) = ${toAirtableStringLiteral(email.toLowerCase())}`;
}

export function mapToAirtableFields(
    data: AirtableRequestBody
): Record<string, unknown> {
    const mappedFields: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(data)) {
        if (value === undefined) {
            continue;
        }

        const airtableFieldName = AIRTABLE_FIELD_MAPPING[key];
        if (airtableFieldName) {
            if (Array.isArray(value)) {
                mappedFields[airtableFieldName] = value.join(", ");
            } else {
                mappedFields[airtableFieldName] = value;
            }
        } else {
            log.warn({ key }, "No Airtable field mapping found for key");
            mappedFields[key] = value;
        }
    }

    return mappedFields;
}
