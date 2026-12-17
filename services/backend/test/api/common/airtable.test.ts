import { Elysia } from "elysia";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The shared setup stubs the limiter out, and it is a no-op when running locally.
vi.mock("@frak-labs/app-essentials", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@frak-labs/app-essentials")>()),
    isRunningLocally: false,
}));
vi.mock("@backend-infrastructure", async () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    rateLimitMiddleware: (
        await vi.importActual<
            typeof import("../../../src/infrastructure/rateLimit/rateLimiter")
        >("../../../src/infrastructure/rateLimit/rateLimiter")
    ).rateLimitMiddleware,
}));

// Import the route AFTER setting up the mock (mocked in vitest-setup.ts)
import {
    airtableRoutes,
    getAirtableRepository,
} from "../../../src/api/common/airtable";
import { noContentPatch } from "../../../src/utils";

// Wrap the routes with `noContentPatch` because Bun rejects
// `new Response("", { status: 204 })`. The patch is normally applied at the
// root app in `src/index.ts`, but tests call routes in isolation.
// See `src/utils/elysiaNoContentPatch.ts` for context.
const app = new Elysia().use(noContentPatch).use(airtableRoutes);

// The route lazily constructs a single (mocked) repository via
// `getAirtableRepository()`; calling it here returns that same memoized
// instance so tests can configure its mocked methods.
const getMockRepository = () =>
    getAirtableRepository() as unknown as {
        processRequest: ReturnType<typeof vi.fn>;
        checkDuplicateEmail: ReturnType<typeof vi.fn>;
        createRecord: ReturnType<typeof vi.fn>;
        sendSlackNotification: ReturnType<typeof vi.fn>;
    };

describe("Airtable Route API", () => {
    beforeEach(() => {
        // Clear all mock calls
        vi.clearAllMocks();
    });

    describe("POST /airtable", () => {
        it("should process valid demo_request table submission when all fields are provided", async () => {
            const mockRepository = getMockRepository();
            const mockResult = { outcome: "created", recordId: "rec123" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            const requestBody = {
                lastName: "Doe",
                firstName: "John",
                company: "Acme Corp",
                phone: "+1234567890",
                email: "john.doe@example.com",
                url: "https://example.com",
                position: "CEO",
                country: "US",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "demo_request",
                requestBody
            );
        });

        it("should process valid simulation table submission when all fields are provided", async () => {
            const mockRepository = getMockRepository();
            const mockResult = { outcome: "created", recordId: "rec456" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            const requestBody = {
                lastName: "Smith",
                firstName: "Jane",
                company: "Tech Inc",
                phone: "+9876543210",
                email: "jane.smith@example.com",
                url: "https://tech.example.com",
                visits: 1000,
                channels: ["twitter", "facebook"],
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=simulation", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "simulation",
                requestBody
            );
        });

        it("should process demo_request submission without optional url field", async () => {
            const mockRepository = getMockRepository();
            const mockResult = { outcome: "created", recordId: "rec789" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            const requestBody = {
                lastName: "Brown",
                firstName: "Charlie",
                company: "StartUp Co",
                phone: "+1111111111",
                email: "charlie@startup.com",
                position: "CTO",
                country: "UK",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "demo_request",
                requestBody
            );
        });

        it("should process simulation submission without optional url field", async () => {
            const mockRepository = getMockRepository();
            const mockResult = { outcome: "created", recordId: "rec999" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            const requestBody = {
                lastName: "Wilson",
                firstName: "Alice",
                company: "Digital Corp",
                phone: "+2222222222",
                email: "alice@digital.com",
                visits: 5000,
                channels: ["instagram"],
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=simulation", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "simulation",
                requestBody
            );
        });

        it("should return 422 when table query parameter is missing", async () => {
            const mockRepository = getMockRepository();
            const requestBody = {
                lastName: "Doe",
                firstName: "John",
                company: "Acme Corp",
                phone: "+1234567890",
                email: "john.doe@example.com",
                position: "CEO",
                country: "US",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            // Elysia returns 422 for validation errors
            expect(response.status).toBe(422);
            expect(mockRepository.processRequest).not.toHaveBeenCalled();
        });

        it("should return 400 when table parameter has invalid value", async () => {
            const mockRepository = getMockRepository();
            const requestBody = {
                lastName: "Doe",
                firstName: "John",
                company: "Acme Corp",
                phone: "+1234567890",
                email: "john.doe@example.com",
                position: "CEO",
                country: "US",
            };

            const response = await app.handle(
                new Request(
                    "http://localhost/airtable?table=invalid_table_name",
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(requestBody),
                    }
                )
            );

            expect(response.status).toBe(400);
            const errorMessage = await response.text();
            expect(errorMessage).toBe(
                "table must be one of 'demo_request', 'simulation', or 'newsletter'"
            );
            expect(mockRepository.processRequest).not.toHaveBeenCalled();
        });

        it("should return 422 when email is missing in request body", async () => {
            const mockRepository = getMockRepository();
            const requestBody = {
                lastName: "Doe",
                firstName: "John",
                company: "Acme Corp",
                phone: "+1234567890",
                position: "CEO",
                country: "US",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            // Elysia returns 422 for validation errors (schema validation)
            expect(response.status).toBe(422);
            expect(mockRepository.processRequest).not.toHaveBeenCalled();
        });

        it("should return 422 when request body is missing required fields for demo_request", async () => {
            const mockRepository = getMockRepository();
            const requestBody = {
                lastName: "Doe",
                // Missing many required fields; matches no union variant
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            // Elysia returns 422 for validation errors
            expect(response.status).toBe(422);
            expect(mockRepository.processRequest).not.toHaveBeenCalled();
        });

        it("should process valid newsletter submission with only email", async () => {
            const mockRepository = getMockRepository();
            const mockResult = { outcome: "created", recordId: "recNews1" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            const requestBody = {
                email: "subscriber@example.com",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "newsletter",
                requestBody
            );
        });

        it("should return 409 when the repository reports a duplicate email", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockResolvedValue({
                outcome: "duplicate",
            });

            const requestBody = {
                lastName: "Doe",
                firstName: "John",
                company: "Acme Corp",
                phone: "+1234567890",
                email: "existing@example.com",
                position: "CEO",
                country: "US",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(409);
            const errorMessage = await response.text();
            expect(errorMessage).toBe("Record with this email already exists");
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "demo_request",
                requestBody
            );
        });

        it("should return a generic 500 that never echoes the upstream error", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockRejectedValue(
                new Error(
                    "Failed to check for duplicate email: HTTPError: Request failed with status code 422 Unprocessable Entity: GET https://api.airtable.com/v0/appsfnUHGcLzwO4Bv/tblEt670VPBhsVkXC?filterByFormula=x"
                )
            );

            const response = await app.handle(
                new Request("http://localhost/airtable?table=newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: "john.doe@example.com" }),
                })
            );

            expect(response.status).toBe(500);
            expect(await response.text()).toBe("Failed to process request");
        });

        it("should return a generic 500 when repository throws non-Error object", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockRejectedValue("String error");

            const response = await app.handle(
                new Request("http://localhost/airtable?table=newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: "john.doe@example.com" }),
                })
            );

            expect(response.status).toBe(500);
            expect(await response.text()).toBe("Failed to process request");
        });

        it("should trim the email before validating it", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockResolvedValue({
                outcome: "created",
                recordId: "recTrim",
            });

            const response = await app.handle(
                new Request("http://localhost/airtable?table=newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: "  John@Example.com \n" }),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "newsletter",
                { email: "john@example.com" }
            );
        });

        it("should lowercase the email before handing it to the repository", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockResolvedValue({
                outcome: "created",
                recordId: "recLower",
            });

            const response = await app.handle(
                new Request("http://localhost/airtable?table=newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: "John.Doe@Example.COM" }),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "newsletter",
                { email: "john.doe@example.com" }
            );
        });

        it.each([
            "a\\' OR TRUE() OR \\'",
            'a\\\'+OR+FIND("a",{Email})',
            "a\\'=\\'a",
            "not-an-email",
        ])("should return 422 for the non-email %s", async (email) => {
            const mockRepository = getMockRepository();

            const response = await app.handle(
                new Request("http://localhost/airtable?table=newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email }),
                })
            );

            expect(response.status).toBe(422);
            expect(mockRepository.processRequest).not.toHaveBeenCalled();
        });

        it("should never forward a field over its length cap", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockResolvedValue({
                outcome: "created",
                recordId: "recCapped",
            });

            const response = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        lastName: "Doe",
                        firstName: "John",
                        company: "x".repeat(10_000),
                        phone: "+1234567890",
                        email: "john.doe@example.com",
                        position: "CEO",
                        country: "US",
                    }),
                })
            );

            // Only the email-only variant still matches, so the field is dropped.
            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "demo_request",
                { email: "john.doe@example.com" }
            );
        });

        it("should rate limit a single client IP to 5 submissions a minute", async () => {
            const mockRepository = getMockRepository();
            mockRepository.processRequest.mockResolvedValue({
                outcome: "created",
                recordId: "recLimit",
            });

            const submit = () =>
                app.handle(
                    new Request("http://localhost/airtable?table=newsletter", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "x-forwarded-for": "203.0.113.77",
                        },
                        body: JSON.stringify({ email: "spam@example.com" }),
                    })
                );

            for (let i = 0; i < 5; i++) {
                expect((await submit()).status).toBe(204);
            }
            expect((await submit()).status).toBe(429);
            expect(mockRepository.processRequest).toHaveBeenCalledTimes(5);
        });

        it("should handle empty table query parameter", async () => {
            const mockRepository = getMockRepository();
            const requestBody = {
                lastName: "Doe",
                firstName: "John",
                company: "Acme Corp",
                phone: "+1234567890",
                email: "john.doe@example.com",
                position: "CEO",
                country: "US",
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(400);
            const errorMessage = await response.text();
            // Empty string triggers the "is required" check first
            expect(errorMessage).toContain("table");
            expect(mockRepository.processRequest).not.toHaveBeenCalled();
        });

        it("should validate simulation table with correct schema (visits and channels)", async () => {
            const mockRepository = getMockRepository();
            const mockResult = { outcome: "created", recordId: "recSim123" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            const requestBody = {
                lastName: "Test",
                firstName: "User",
                company: "Test Company",
                phone: "+1234567890",
                email: "test@example.com",
                visits: 250,
                channels: ["email", "social", "search"],
            };

            const response = await app.handle(
                new Request("http://localhost/airtable?table=simulation", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(requestBody),
                })
            );

            expect(response.status).toBe(204);
            expect(mockRepository.processRequest).toHaveBeenCalledWith(
                "simulation",
                requestBody
            );
        });

        it("should accept either union type schema variant", async () => {
            const mockRepository = getMockRepository();
            // Union types in Elysia accept either variant, so this test verifies
            // that the validation accepts valid data from either schema
            const mockResult = { outcome: "created", recordId: "recUnion1" };
            mockRepository.processRequest.mockResolvedValue(mockResult);

            // Test with demo_request schema
            const demoRequestBody = {
                lastName: "Test",
                firstName: "User",
                company: "Test Company",
                phone: "+1234567890",
                email: "test1@example.com",
                position: "CEO",
                country: "US",
            };

            const response1 = await app.handle(
                new Request("http://localhost/airtable?table=demo_request", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(demoRequestBody),
                })
            );

            expect(response1.status).toBe(204);

            // Test with simulation schema
            const simulationBody = {
                lastName: "Test",
                firstName: "User",
                company: "Test Company",
                phone: "+1234567890",
                email: "test2@example.com",
                visits: 100,
                channels: ["email"],
            };

            const response2 = await app.handle(
                new Request("http://localhost/airtable?table=simulation", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(simulationBody),
                })
            );

            expect(response2.status).toBe(204);
        });
    });
});
