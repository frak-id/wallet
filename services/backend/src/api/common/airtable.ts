import { log, rateLimitMiddleware } from "@backend-infrastructure";
import { Elysia, status, t } from "elysia";
import {
    AirtableRepository,
    AirtableRequestBodyType,
    type TableType,
} from "../../infrastructure/integrations/airtable";

// Lazy: a missing AIRTABLE_API_KEY should 500 this route, not crash the
// whole backend (incl. /health) at module-load time.
let airtableRepository: AirtableRepository | undefined;
export function getAirtableRepository(): AirtableRepository {
    if (!airtableRepository) {
        airtableRepository = new AirtableRepository();
    }
    return airtableRepository;
}

/**
 * Airtable API routes for external integrations
 * Used by landing pages and other external services
 */
export const airtableRoutes = new Elysia({ name: "Routes.airtable" })
    .use(
        rateLimitMiddleware({
            bucket: "common-airtable",
            windowMs: 60_000,
            maxRequests: 5,
        })
    )
    .post(
        "/airtable",
        async ({ body, query }) => {
            // Validate required parameters
            if (!query.table) {
                return status(
                    400,
                    "table query parameter is required (demo_request, simulation, or newsletter)"
                );
            }

            if (
                !["demo_request", "simulation", "newsletter"].includes(
                    query.table
                )
            ) {
                return status(
                    400,
                    "table must be one of 'demo_request', 'simulation', or 'newsletter'"
                );
            }

            const tableType = query.table as TableType;

            try {
                const result = await getAirtableRepository().processRequest(
                    tableType,
                    { ...body, email: body.email.toLowerCase() }
                );
                if (result.outcome === "duplicate") {
                    return status(409, "Record with this email already exists");
                }
                return status(204);
            } catch (err) {
                // The upstream error carries the Airtable base and table ids.
                log.error({ err, tableType }, "Airtable operation failed");
                return status(500, "Failed to process request");
            }
        },
        {
            // Before validation, so a padded email still passes the format check.
            transform({ body }) {
                if (
                    typeof body === "object" &&
                    body !== null &&
                    "email" in body &&
                    typeof body.email === "string"
                ) {
                    body.email = body.email.trim();
                }
            },
            body: AirtableRequestBodyType,
            query: t.Object({
                table: t.String(),
            }),
            response: {
                204: t.Void(),
                400: t.String(),
                409: t.String(),
                500: t.String(),
            },
        }
    );
