import type { Page, Route } from "@playwright/test";

/** PostHog capture proxy; the client batches to `POST /batch/`. */
const POSTHOG_ROUTE = "https://e.frak.id/**";

export class AnalyticsApi {
    constructor(private readonly page: Page) {}

    async mockAnalyticsRoute() {
        await this.page.route(POSTHOG_ROUTE, (route) =>
            route.fulfill({ status: 200, body: '{"status":"Ok"}' })
        );
    }

    async interceptAnalyticsRoute(handler: (route: Route) => void) {
        await this.page.route(POSTHOG_ROUTE, handler);
    }
}
